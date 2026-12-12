import { applyElectricalLimits } from "./ElectricalLimits.ts";
import type { EnergyData, VehicleChargeState } from "../types.ts";
import { SolarAllocator } from "./SolarAllocator.ts";
import { DecisionChecks, formatBatterySocPct } from "./DecisionChecks.ts";
import type { DecisionCheck } from "./DecisionChecks.ts";
import { isScheduleActiveNow } from "./Schedules.ts";
import type {
  ControllerConfig,
  ControlStateUpdates,
  DebounceResult,
  EngineInput,
  EngineOutput,
  EngineSchedule,
  EngineVehicleInput,
  EvalResult,
  PipelineDecision,
  VehicleControlState,
  VehicleDecision,
} from "./types.ts";
import { createControlState } from "./types.ts";

const ENERGY_UNAVAILABLE_GRACE_MS = 90_000;

/** Pure decision engine for the charge controller.
 *
 *  Owns per-vehicle runtime state (grace periods, cooldowns, amp debouncing)
 *  and exposes a single `decide()` method that takes the current state of the
 *  world and returns per-vehicle decisions.
 *
 *  No I/O, no database, no adapters. The caller (ChargeController or the
 *  simulator) executes the returned decisions. */
export class ControllerEngine {
  private controlStates = new Map<string, VehicleControlState>();

  /** Make decisions for all vehicles in a single loop iteration. */
  decide(input: EngineInput): EngineOutput {
    const {
      config,
      vehicles,
      schedules,
      energy,
      now,
      timestamp,
      energyUnavailable = false,
      energyUnavailableDetail = "Live energy data unavailable",
      runtimeConfigOverrides,
      blockedChargeScheduleIdsByVehicle,
    } = input;
    if (!config.chargingEnabled) {
      const pauseDetail = "Charging disabled";
      const decisions = new Map(
        vehicles.map((vehicle): [string, VehicleDecision] => {
          const cs = this.getControlState(vehicle.id);
          this.resetControlTimers(cs);
          cs.allocatedAmps = null;
          // The global switch disables automation, but it must never weaken an
          // explicit STOP or leave an automatic solar charge running.
          const automaticMode = vehicle.mode === "auto" ||
            vehicle.mode === "vacation";
          const enforceStop = (vehicle.mode === "stop" || automaticMode) &&
            vehicle.state?.isCharging === true;
          const stopReason = vehicle.mode === "stop"
            ? "mode_stop" as const
            : "charging_disabled" as const;
          const stopDetail = vehicle.mode === "stop"
            ? "Stop — mode set to stop"
            : "Stop — automatic charging disabled";
          return [vehicle.id, {
            action: enforceStop ? "stop" : "none",
            reason: enforceStop ? stopReason : "charging_disabled",
            detail: enforceStop ? stopDetail : pauseDetail,
            targetAmps: null,
            checks: [],
          }];
        }),
      );
      return {
        decisions: applyElectricalLimits(input, decisions),
        controlStates: this.controlStates,
      };
    }

    // Both stored solar modes always use excess-solar-only behavior outside
    // schedules, even if legacy global solar-tracking settings are disabled.
    const solarOnlyConfig: ControllerConfig = {
      ...config,
      solarTrackingEnabled: true,
      solarTrackingMode: "solar_only",
      solarReference: "excess",
    };
    const eligibleForSolarAllocation = vehicles
      .filter((v) => {
        const vehicleConfig = {
          ...config,
          ...runtimeConfigOverrides?.get(v.id),
        };
        if (vehicleConfig.oscillationPaused) return false;
        const blockedIds = blockedChargeScheduleIdsByVehicle?.get(v.id);
        const vehicleSchedules = this.filterBlockedChargeSchedules(
          schedules,
          blockedIds,
        );
        return !this.hasActiveChargeSchedule(
          v,
          vehicleConfig,
          vehicleSchedules,
          now,
        );
      })
      .map((v) => {
        if (!v.state) return v;
        const maximum = config.vehicleCurrentLimits?.[v.id] ??
          v.state.chargeAmpsMax;
        return {
          ...v,
          state: {
            ...v.state,
            chargeAmpsMax: Math.min(
              v.state.chargeAmpsMax,
              maximum,
              config.vehicleSolarCurrentLimits?.[v.id] ??
                v.state.chargeAmpsMax,
            ),
          },
        };
      });
    const allocation = SolarAllocator.allocate(
      eligibleForSolarAllocation,
      solarOnlyConfig,
      energy,
    );
    vehicles.forEach((vehicle) => {
      const cs = this.getControlState(vehicle.id);
      cs.allocatedAmps = allocation.get(vehicle.id) ?? null;
    });

    const decisions = new Map(
      vehicles.map((vehicle): [string, VehicleDecision] => {
        const vehicleConfig = {
          ...config,
          ...runtimeConfigOverrides?.get(vehicle.id),
        };
        const blockedIds = blockedChargeScheduleIdsByVehicle?.get(vehicle.id);
        const vehicleSchedules = this.filterBlockedChargeSchedules(
          schedules,
          blockedIds,
        );
        return [
          vehicle.id,
          this.decideVehicle(
            vehicle,
            vehicleConfig,
            vehicleSchedules,
            energy,
            now,
            timestamp,
            energyUnavailable,
            energyUnavailableDetail,
          ),
        ];
      }),
    );

    return {
      decisions: applyElectricalLimits(input, decisions),
      controlStates: this.controlStates,
    };
  }

  /** Read a vehicle's control state (for the orchestrator's event emission). */
  getControlState(vehicleId: string): VehicleControlState {
    const existing = this.controlStates.get(vehicleId);
    if (existing) return existing;
    const cs = createControlState();
    this.controlStates.set(vehicleId, cs);
    return cs;
  }

  // ---- Per-vehicle decision ----

  private decideVehicle(
    vehicle: EngineVehicleInput,
    config: ControllerConfig,
    schedules: EngineSchedule[],
    energy: EnergyData | null,
    now: Date,
    timestamp: number,
    energyUnavailable: boolean,
    energyUnavailableDetail: string,
  ): VehicleDecision {
    const controlState = this.getControlState(vehicle.id);

    // Priority 1: Mode STOP is the only priority above an active schedule.
    if (vehicle.mode === "stop") {
      this.resetControlTimers(controlState);
      controlState.allocatedAmps = null;
      return {
        ...this.decideStopMode(vehicle.state),
        checks: [DecisionChecks.mode("stop")],
      };
    }

    const precondition = this.checkPreconditions(vehicle);

    // Priority 2: Active charge schedule (when mode permits schedules and now is
    // within an enabled window). Early return BEFORE any safety, oscillation,
    // blockout, inverter-telemetry, battery-protection, or solar evaluation, and
    // reset all runtime timers/counters so no residual block remains.
    if (!precondition.decision && vehicle.mode === "auto" && vehicle.state) {
      const schedule = this.evaluateSchedule(
        vehicle,
        vehicle.state,
        config,
        schedules,
        now,
      );
      if (schedule.decision) {
        this.resetControlTimers(controlState);
        controlState.allocatedAmps = null;
        controlState.scheduledChargeActive =
          schedule.decision.action !== "stop" || vehicle.state.isCharging;
        return {
          ...schedule.decision,
          checks: [
            ...precondition.checks,
            DecisionChecks.mode(vehicle.mode),
            ...schedule.checks,
          ],
          scheduleLimitContext: schedule.scheduleLimitContext,
        };
      }
    }

    if (config.oscillationPaused) {
      this.resetControlTimers(controlState);
      controlState.allocatedAmps = null;
      const pauseDetail =
        "Stabilisation pause — automatic recovery after five minutes once STOP is confirmed";
      const automaticMode = vehicle.mode === "auto" ||
        vehicle.mode === "vacation";
      const enforceStop = automaticMode &&
        vehicle.state?.isCharging === true;
      return {
        action: enforceStop ? "stop" : "none",
        reason: "charging_disabled",
        detail: enforceStop ? `Stop — ${pauseDetail}` : pauseDetail,
        targetAmps: null,
        checks: [],
      };
    }

    if (precondition.decision) {
      if (!vehicle.state?.isCharging || vehicle.state.isHome !== true) {
        controlState.scheduledChargeActive = false;
      }
      return { ...precondition.decision, checks: precondition.checks };
    }

    if (!vehicle.state) {
      throw new Error(
        `Vehicle ${vehicle.id} passed preconditions without state`,
      );
    }
    const state = vehicle.state;
    if (!state.isCharging) {
      controlState.scheduledChargeActive = false;
    }
    const checks = [...precondition.checks];

    checks.push(DecisionChecks.mode(vehicle.mode));

    // Explicit CHARGE NOW is immediate; neither charge nor blockout schedules
    // may replace that user decision.
    if (vehicle.mode === "charge_now") {
      this.resetControlTimers(controlState);
      controlState.allocatedAmps = null;
      return { ...this.decideChargeNowMode(state), checks };
    }

    // Blockouts remain a safety restriction for solar regulation outside an
    // active charge schedule.
    const blockout = this.evaluateBlockout(
      state,
      config,
      schedules,
      now,
    );
    checks.push(...blockout.checks);
    if (blockout.decision) {
      if (blockout.stateUpdates) {
        Object.assign(controlState, blockout.stateUpdates);
      }
      controlState.batteryDischargeStartedAt = null;
      return { ...blockout.decision, checks };
    }

    if (energyUnavailable) {
      return this.decideEnergyUnavailable(
        state,
        vehicle.id,
        config,
        timestamp,
        energyUnavailableDetail,
        checks,
      );
    }
    controlState.energyUnavailableStartedAt = null;

    // SOLAR ONLY (stored as "vacation") never uses charge schedules.
    if (vehicle.mode === "vacation") {
      return this.decideSolarOnlyMode(
        state,
        config,
        energy,
        timestamp,
        checks,
        vehicle.id,
        "vacation",
      );
    }

    // Priority 3: SOLAR + CLOCK outside any active charge schedule.
    checks.push(DecisionChecks.chargeScheduleNone());
    return this.decideSolarOnlyMode(
      state,
      config,
      energy,
      timestamp,
      checks,
      vehicle.id,
      null,
    );
  }

  private resetControlTimers(cs: VehicleControlState): void {
    cs.graceStartedAt = null;
    cs.graceNotified = false;
    cs.cooldownUntil = null;
    cs.batteryDischargeStartedAt = null;
    cs.blockoutChargeNotified = false;
    cs.pendingAmps = null;
    cs.pendingSince = null;
    cs.solarSafeStartPending = false;
    cs.energyUnavailableStartedAt = null;
    cs.scheduledChargeActive = false;
  }

  private hasActiveChargeSchedule(
    vehicle: EngineVehicleInput,
    config: ControllerConfig,
    schedules: EngineSchedule[],
    now: Date,
  ): boolean {
    if (vehicle.mode !== "auto" || !vehicle.state) return false;
    if (!vehicle.state.isPluggedIn || vehicle.state.isHome !== true) {
      return false;
    }
    const atLimit = vehicle.state.batteryLevel >= vehicle.state.chargeLimit;
    const nearLimitAndDone = !vehicle.state.isCharging &&
      vehicle.state.chargeLimit === 100 && vehicle.state.batteryLevel >= 99;
    if (atLimit || nearLimitAndDone) return false;
    return schedules.some((s) =>
      s.scheduleType === "charge" &&
      s.enabled &&
      (s.vehicleId === vehicle.id || s.vehicleId === null) &&
      isScheduleActiveNow(s, now, config.timezone)
    );
  }

  private decideEnergyUnavailable(
    state: VehicleChargeState,
    vehicleId: string,
    config: ControllerConfig,
    timestamp: number,
    detail: string,
    checks: DecisionCheck[],
  ): VehicleDecision {
    const controlState = this.getControlState(vehicleId);
    const startedAt = controlState.energyUnavailableStartedAt ?? timestamp;
    controlState.energyUnavailableStartedAt = startedAt;
    const elapsedMs = Math.max(0, timestamp - startedAt);
    const elapsedSec = Math.round(elapsedMs / 1000);
    const graceSec = Math.round(ENERGY_UNAVAILABLE_GRACE_MS / 1000);
    const unavailableCheck = DecisionChecks.energyUnavailable(
      detail,
      elapsedSec,
      graceSec,
    );
    const allChecks = [
      ...checks,
      DecisionChecks.batteryPrioritySkip(config.batteryPriorityEnabled),
      DecisionChecks.solarTrackingSkip(config.solarTrackingEnabled),
      unavailableCheck,
    ];

    if (!state.isCharging) {
      return {
        action: "none",
        reason: "energy_unavailable",
        detail: `${detail} — automatic start suspended`,
        targetAmps: null,
        checks: allChecks,
      };
    }

    if (
      controlState.scheduledChargeActive ||
      elapsedMs >= ENERGY_UNAVAILABLE_GRACE_MS
    ) {
      return {
        action: "stop",
        reason: "energy_unavailable",
        detail: controlState.scheduledChargeActive
          ? `Stop — schedule ended — ${detail}`
          : `Stop — ${detail} for ${elapsedSec}s`,
        targetAmps: null,
        checks: allChecks,
      };
    }

    if (state.chargeAmps > state.chargeAmpsMin) {
      return {
        action: "adjust_amps",
        reason: "energy_unavailable",
        detail:
          `Adjust to ${state.chargeAmpsMin}A — ${detail} (${elapsedSec}s/${graceSec}s)`,
        targetAmps: state.chargeAmpsMin,
        checks: allChecks,
      };
    }

    return {
      action: "none",
      reason: "energy_unavailable",
      detail:
        `Holding at ${state.chargeAmpsMin}A — ${detail} (${elapsedSec}s/${graceSec}s)`,
      targetAmps: state.chargeAmpsMin,
      checks: allChecks,
    };
  }

  private filterBlockedChargeSchedules(
    schedules: EngineSchedule[],
    blockedIds: ReadonlySet<string> | undefined,
  ): EngineSchedule[] {
    if (!blockedIds?.size) return schedules;
    return schedules.filter((schedule) =>
      schedule.scheduleType !== "charge" || !blockedIds.has(schedule.id)
    );
  }

  // ---- Preconditions ----

  private checkPreconditions(
    vehicle: EngineVehicleInput,
  ): EvalResult {
    const { state } = vehicle;
    const checks: DecisionCheck[] = [];

    if (!state) {
      checks.push(DecisionChecks.vehicleStateUnavailable());
      return {
        decision: {
          action: "none",
          reason: "no_state",
          detail: "No vehicle state available",
          targetAmps: null,
        },
        checks,
      };
    }

    checks.push(DecisionChecks.pluggedIn(state.isPluggedIn));
    if (!state.isPluggedIn) {
      return {
        decision: {
          action: "none",
          reason: "not_plugged_in",
          detail: "Not plugged in",
          targetAmps: null,
        },
        checks,
      };
    }

    checks.push(DecisionChecks.location(state.isHome));
    // Automation is allowed only when location positively confirms home.
    // Unknown must fail closed: otherwise a plugged-in vehicle could start at
    // another charging location.
    if (state.isHome !== true) {
      return {
        decision: {
          action: "none",
          reason: "away_from_home",
          detail: state.isHome === false
            ? "Away from home — automation suspended"
            : "Home location not confirmed — automation suspended",
          targetAmps: null,
        },
        checks,
      };
    }

    const atLimit = state.batteryLevel >= state.chargeLimit;
    const atFullTarget = state.chargeLimit === 100 && state.batteryLevel >= 99;
    const nearLimitAndDone = !state.isCharging && atFullTarget;
    checks.push(DecisionChecks.batteryAtLimit(
      atLimit,
      nearLimitAndDone,
      state.batteryLevel,
      state.chargeLimit,
    ));

    if (atLimit) {
      return {
        decision: {
          action: state.isCharging ? "stop" : "none",
          reason: "battery_at_limit",
          detail: state.isCharging
            ? "Stop — battery at charge limit"
            : "Already stopped — battery at limit",
          targetAmps: null,
        },
        checks,
      };
    }

    if (nearLimitAndDone) {
      return {
        decision: {
          action: "none",
          reason: "battery_at_limit",
          detail:
            `Vehicle stopped at ${state.batteryLevel}% — within 1% of ${state.chargeLimit}% limit, not retrying`,
          targetAmps: null,
        },
        checks,
      };
    }

    return { decision: null, checks };
  }

  // ---- Mode handlers ----

  private decideStopMode(state: VehicleChargeState | null): PipelineDecision {
    return {
      action: state?.isCharging === true ? "stop" : "none",
      reason: "mode_stop",
      detail: state?.isCharging === true
        ? "Stop — mode set to stop"
        : "Already stopped",
      targetAmps: null,
    };
  }

  private decideChargeNowMode(state: VehicleChargeState): PipelineDecision {
    const amps = state.chargeAmpsMax;
    if (!state.isCharging) {
      return {
        action: "start",
        reason: "charge_now",
        detail: `Start charging at ${amps}A (charge_now)`,
        targetAmps: amps,
      };
    }
    if (state.chargeAmps !== amps) {
      return {
        action: "adjust_amps",
        reason: "charge_now",
        detail: `Adjust to ${amps}A (charge_now)`,
        targetAmps: amps,
      };
    }
    return {
      action: "none",
      reason: "charge_now",
      detail: `Already charging at ${amps}A (charge_now)`,
      targetAmps: amps,
    };
  }

  // ---- Solar-only behavior shared by both solar modes ----

  private decideSolarOnlyMode(
    state: VehicleChargeState,
    config: ControllerConfig,
    energy: EnergyData | null,
    timestamp: number,
    outerChecks: DecisionCheck[],
    vehicleId: string,
    reasonOverride: "vacation" | null,
  ): VehicleDecision {
    const cs = this.getControlState(vehicleId);
    const allChecks = [...outerChecks];

    const battery = this.evaluateBatteryProtection(
      state,
      config,
      energy,
      timestamp,
      cs,
    );
    allChecks.push(...battery.checks);
    if (battery.stateUpdates) Object.assign(cs, battery.stateUpdates);
    if (battery.decision) {
      return {
        ...battery.decision,
        reason: reasonOverride ?? battery.decision.reason,
        checks: allChecks,
      };
    }

    // Both SOLAR ONLY and SOLAR + CLOCK outside a schedule mean:
    // - solar surplus only
    // - never intentionally supplement from the grid
    // - solar tracking active even if normal Auto solar tracking is disabled
    const solarOnlyConfig: ControllerConfig = {
      ...config,
      solarTrackingEnabled: true,
      solarTrackingMode: "solar_only",
      solarReference: "excess",
    };

    const solar = this.evaluateSolarTracking(
      state,
      solarOnlyConfig,
      energy,
      timestamp,
      cs,
    );
    allChecks.push(...solar.checks);

    if (solar.decision) {
      if (solar.stateUpdates) Object.assign(cs, solar.stateUpdates);
      if (solar.decision.action === "stop") {
        cs.batteryDischargeStartedAt = null;
      }
      return {
        ...solar.decision,
        reason: reasonOverride ?? solar.decision.reason,
        checks: allChecks,
      };
    }

    return {
      action: state.isCharging ? "stop" : "none",
      reason: reasonOverride ?? "solar_tracking",
      detail: state.isCharging
        ? "Stop — no usable solar surplus"
        : "Solar only — waiting for solar surplus",
      targetAmps: null,
      checks: allChecks,
      suspendable: !state.isCharging,
    };
  }

  // ---- Evaluation steps ----

  private evaluateBlockout(
    state: VehicleChargeState,
    config: ControllerConfig,
    schedules: EngineSchedule[],
    now: Date,
  ): EvalResult {
    const activeBlockout = schedules.find(
      (s) =>
        s.scheduleType === "blockout" && s.enabled &&
        isScheduleActiveNow(s, now, config.timezone),
    );
    const checks: DecisionCheck[] = [
      DecisionChecks.blockoutSchedule(activeBlockout ?? null),
    ];
    if (!activeBlockout) return { decision: null, checks };

    return {
      decision: {
        action: state.isCharging ? "stop" : "none",
        reason: "blockout",
        detail: state.isCharging
          ? `Stop — blockout schedule active (${activeBlockout.startTime}-${activeBlockout.endTime})`
          : "Blocked by blockout schedule",
        targetAmps: null,
        suspendable: !state.isCharging,
      },
      checks,
      // Track blockout charge notification state — the orchestrator reads
      // this flag to decide whether to emit the notification event
      stateUpdates: { blockoutChargeNotified: state.isCharging },
    };
  }

  private evaluateSchedule(
    vehicle: EngineVehicleInput,
    state: VehicleChargeState,
    config: ControllerConfig,
    schedules: EngineSchedule[],
    now: Date,
  ): EvalResult {
    const checks: DecisionCheck[] = [];
    const activeCharge = schedules.find((s) =>
      s.scheduleType === "charge" && s.enabled &&
      (s.vehicleId === vehicle.id || s.vehicleId === null) &&
      isScheduleActiveNow(s, now, config.timezone)
    );
    if (!activeCharge) {
      checks.push(DecisionChecks.chargeScheduleNone());
      return { decision: null, checks };
    }

    const limitReached = activeCharge.chargeLimitPct !== null &&
      state.batteryLevel >= activeCharge.chargeLimitPct;
    checks.push(DecisionChecks.chargeSchedule(
      activeCharge,
      state.batteryLevel,
      limitReached,
    ));
    if (activeCharge.chargeLimitPct !== null && limitReached) {
      return {
        decision: {
          action: state.isCharging ? "stop" : "none",
          reason: "schedule",
          detail: state.isCharging
            ? `Stop — scheduled charge target reached (${state.batteryLevel}% >= ${activeCharge.chargeLimitPct}%)`
            : `Scheduled charge target reached (${state.batteryLevel}% >= ${activeCharge.chargeLimitPct}%)`,
          targetAmps: null,
        },
        checks,
        scheduleLimitContext: {
          scheduleLimitPct: activeCharge.chargeLimitPct,
          batteryLevel: state.batteryLevel,
        },
      };
    }

    const amps = activeCharge.chargeAmps ?? state.chargeAmpsMax;
    const makeDecision = (
      action: PipelineDecision["action"],
      detail: string,
    ): EvalResult => ({
      decision: { action, reason: "schedule", detail, targetAmps: amps },
      checks,
    });

    if (!state.isCharging) {
      return makeDecision(
        "start",
        `Start charging at ${amps}A (schedule ${activeCharge.startTime}-${activeCharge.endTime})`,
      );
    }
    if (state.chargeAmps !== amps) {
      return makeDecision("adjust_amps", `Adjust to ${amps}A (schedule)`);
    }
    return makeDecision("none", `Already charging at ${amps}A (schedule)`);
  }

  private evaluateBatteryProtection(
    state: VehicleChargeState,
    config: ControllerConfig,
    energy: EnergyData | null,
    timestamp: number,
    controlState: Readonly<VehicleControlState>,
  ): EvalResult {
    const checks: DecisionCheck[] = [];
    if (!config.batteryPriorityEnabled || !energy) {
      checks.push(DecisionChecks.batteryPrioritySkip(
        config.batteryPriorityEnabled,
      ));
      return {
        decision: null,
        checks,
        stateUpdates: { batteryDischargeStartedAt: null },
      };
    }

    const belowLimit = energy.batterySoc !== null &&
      energy.batterySoc < config.batteryPriorityLimit;
    checks.push(DecisionChecks.batteryPriority(
      energy.batterySoc,
      config.batteryPriorityLimit,
      belowLimit,
    ));

    if (belowLimit && energy.batterySoc !== null) {
      const displaySoc = formatBatterySocPct(
        energy.batterySoc,
        config.batteryPriorityLimit,
        true,
      );
      return {
        decision: {
          action: state.isCharging ? "stop" : "none",
          reason: "battery_priority",
          detail: state.isCharging
            ? `Stop — home battery below minimum SOC (${displaySoc}% < ${config.batteryPriorityLimit}%)`
            : `Waiting — home battery below minimum SOC (${displaySoc}% < ${config.batteryPriorityLimit}%)`,
          targetAmps: null,
        },
        checks,
        stateUpdates: { batteryDischargeStartedAt: null },
      };
    }

    const dischargeW = energy.batteryPowerW === null
      ? null
      : Math.max(0, energy.batteryPowerW);
    const excessiveDischarge = dischargeW !== null &&
      dischargeW > config.batteryDischargeToleranceW;

    if (!excessiveDischarge) {
      checks.push(DecisionChecks.batteryDischarge(
        dischargeW,
        config.batteryDischargeToleranceW,
      ));
      return {
        decision: null,
        checks,
        stateUpdates: { batteryDischargeStartedAt: null },
      };
    }

    if (!state.isCharging) {
      checks.push(DecisionChecks.batteryDischarge(
        dischargeW,
        config.batteryDischargeToleranceW,
      ));
      return {
        decision: {
          action: "none",
          reason: "battery_priority",
          detail: `Waiting — home battery discharging at ${
            Math.round(dischargeW)
          }W (tolerance ${config.batteryDischargeToleranceW}W)`,
          targetAmps: null,
        },
        checks,
        stateUpdates: { batteryDischargeStartedAt: null },
      };
    }

    const startedAt = controlState.batteryDischargeStartedAt ?? timestamp;
    const elapsedSec = Math.round((timestamp - startedAt) / 1000);
    const graceSec = config.batteryDischargeGraceMinutes * 60;
    checks.push(DecisionChecks.batteryDischarge(
      dischargeW,
      config.batteryDischargeToleranceW,
      elapsedSec,
      graceSec,
    ));

    if (elapsedSec < graceSec) {
      return {
        decision: null,
        checks,
        stateUpdates: { batteryDischargeStartedAt: startedAt },
      };
    }

    return {
      decision: {
        action: "stop",
        reason: "battery_priority",
        detail: `Stop — home battery discharging at ${
          Math.round(dischargeW)
        }W for ${elapsedSec}s (tolerance ${config.batteryDischargeToleranceW}W)`,
        targetAmps: null,
      },
      checks,
      stateUpdates: { batteryDischargeStartedAt: null },
    };
  }

  private evaluateSolarTracking(
    state: VehicleChargeState,
    config: ControllerConfig,
    energy: EnergyData | null,
    timestamp: number,
    controlState: Readonly<VehicleControlState>,
  ): EvalResult {
    const checks: DecisionCheck[] = [];
    if (!config.solarTrackingEnabled || !energy) {
      checks.push(DecisionChecks.solarTrackingSkip(
        config.solarTrackingEnabled,
      ));
      return { decision: null, checks };
    }

    // Apply this ceiling only after explicit modes and charge schedules have
    // been resolved. Keep measured current intact for power accounting.
    const solarMax = Math.min(
      state.chargeAmpsMax,
      config.vehicleSolarCurrentLimits?.[state.vehicleId] ??
        state.chargeAmpsMax,
    );
    if (solarMax < state.chargeAmpsMin) {
      return {
        decision: {
          action: state.isCharging ? "stop" : "none",
          reason: "power_limit",
          detail: "Solar current limit is below the vehicle minimum",
          targetAmps: null,
        },
        checks,
        stateUpdates: { pendingAmps: null, pendingSince: null },
      };
    }
    const result = this.processSolarTracking(
      { ...state, chargeAmpsMax: solarMax },
      config,
      energy,
      timestamp,
      controlState,
    );
    return {
      decision: result.decision,
      checks: [...checks, ...result.checks],
      stateUpdates: result.stateUpdates,
    };
  }

  // ---- Solar tracking ----

  private processSolarTracking(
    state: VehicleChargeState,
    config: ControllerConfig,
    energy: EnergyData,
    timestamp: number,
    controlState: Readonly<VehicleControlState>,
  ): EvalResult {
    const checks: DecisionCheck[] = [];

    const minSolar = this.checkMinSolarGeneration(
      state,
      config,
      energy,
      controlState,
    );
    checks.push(...minSolar.checks);
    if (minSolar.decision) {
      return {
        decision: minSolar.decision,
        checks,
        stateUpdates: minSolar.stateUpdates,
      };
    }

    const minExcess = this.checkMinExcessSolar(
      state,
      config,
      energy,
      controlState,
    );
    checks.push(...minExcess.checks);
    if (minExcess.decision) {
      return {
        decision: minExcess.decision,
        checks,
        stateUpdates: minExcess.stateUpdates,
      };
    }

    const voltage = SolarAllocator.resolveVoltage(state, energy, config);
    const phases = SolarAllocator.resolvePhases(state, config);

    const availableW = SolarAllocator.calculateAvailableSolar(
      config,
      energy,
      state,
      voltage,
      phases,
    );
    const targetAmps = controlState.allocatedAmps ??
      Math.floor(availableW / (voltage * phases));
    const clampedAmps = Math.max(
      state.chargeAmpsMin,
      Math.min(state.chargeAmpsMax, targetAmps),
    );

    checks.push(DecisionChecks.solarAvailable(
      availableW,
      targetAmps,
      state.chargeAmpsMin,
      state.chargeAmpsMax,
    ));

    // Production below the minimum generation threshold. Reaching here means
    // the vehicle is charging and production is above zero — checkMinSolarGeneration
    // handles every other case — so put the dip through the grace period
    // (drop to min amps, then stop) instead of charging on through it.
    const solarKw = energy.solarProductionW / 1000;
    const belowMinGeneration = solarKw < config.minSolarGenerationKw;

    if (belowMinGeneration || targetAmps < state.chargeAmpsMin) {
      const reason = belowMinGeneration
        ? belowMinGenerationReason(solarKw, config.minSolarGenerationKw)
        : insufficientSolarReason(availableW, targetAmps, state.chargeAmpsMin);
      const result = this.handleInsufficientSolar(
        state,
        controlState,
        config,
        timestamp,
        reason,
      );
      checks.push(...result.checks);
      return {
        decision: result.decision,
        checks,
        stateUpdates: result.stateUpdates,
      };
    }

    const result = this.handleSufficientSolar(
      state,
      controlState,
      config,
      timestamp,
      clampedAmps,
      availableW,
    );
    checks.push(...result.checks);
    return {
      decision: result.decision,
      checks,
      stateUpdates: result.stateUpdates,
    };
  }

  private handleSufficientSolar(
    state: VehicleChargeState,
    controlState: Readonly<VehicleControlState>,
    config: ControllerConfig,
    timestamp: number,
    clampedAmps: number,
    availableW: number,
  ): EvalResult {
    const checks: DecisionCheck[] = [];
    const stateUpdates: ControlStateUpdates = {
      graceStartedAt: null,
      graceNotified: false,
      scheduledChargeActive: false,
    };

    // Check cooldown: don't restart if recently stopped
    if (controlState.cooldownUntil && timestamp < controlState.cooldownUntil) {
      const remainingSec = Math.round(
        (controlState.cooldownUntil - timestamp) / 1000,
      );
      checks.push(DecisionChecks.cooldown(remainingSec));
      return {
        decision: {
          action: "none",
          reason: "cooldown",
          detail: `Cooldown active — ${remainingSec}s remaining`,
          targetAmps: null,
        },
        checks,
        stateUpdates,
      };
    }
    stateUpdates.cooldownUntil = null;

    // Tesla Solar starts are deliberately pre-armed at the hardware minimum.
    // That safety step must not turn a normal 5A→6/7A startup ramp into a
    // multi-minute wait under the steady-state amp debounce. Cover both a
    // controller-issued start and Tesla resuming itself after a limit change.
    const debounce = this.debounceSolarAmps(
      state,
      controlState,
      config,
      clampedAmps,
      timestamp,
    );
    stateUpdates.pendingAmps = debounce.pendingAmps;
    stateUpdates.pendingSince = debounce.pendingSince;
    stateUpdates.solarSafeStartPending = !state.isCharging;
    const debouncedAmps = debounce.amps;
    if (debouncedAmps !== clampedAmps) {
      checks.push(DecisionChecks.ampDebounce(debouncedAmps, clampedAmps));
    }

    if (!state.isCharging) {
      return {
        decision: {
          action: "start",
          reason: "solar_tracking",
          detail: `Start charging at ${debouncedAmps}A (solar tracking)`,
          targetAmps: debouncedAmps,
        },
        checks,
        stateUpdates,
      };
    }
    const actualAmps = state.chargeAmpsActual;
    const measuredAmpsAvailable = actualAmps !== undefined && actualAmps > 0;
    const measuredAmpsMismatch = measuredAmpsAvailable &&
      actualAmps !== debouncedAmps;
    if (state.chargeAmps !== debouncedAmps || measuredAmpsMismatch) {
      return {
        decision: {
          action: "adjust_amps",
          reason: "solar_tracking",
          detail: `Adjust to ${debouncedAmps}A (solar: ${
            Math.round(availableW)
          }W)`,
          targetAmps: debouncedAmps,
        },
        checks,
        stateUpdates,
      };
    }
    return {
      decision: {
        action: "none",
        reason: "solar_tracking",
        detail: `Already charging at ${debouncedAmps}A (solar: ${
          Math.round(availableW)
        }W)`,
        targetAmps: debouncedAmps,
      },
      checks,
      stateUpdates,
    };
  }

  private handleInsufficientSolar(
    state: VehicleChargeState,
    controlState: Readonly<VehicleControlState>,
    config: ControllerConfig,
    timestamp: number,
    reason: string,
  ): EvalResult {
    const checks: DecisionCheck[] = [];
    const graceReset: ControlStateUpdates = {
      graceStartedAt: null,
      graceNotified: false,
    };

    if (!state.isCharging) {
      if (config.solarTrackingMode === "solar_grid") {
        return {
          decision: this.solarGridFallback(state, reason),
          checks,
          stateUpdates: graceReset,
        };
      }
      return {
        decision: {
          action: "none",
          reason: "solar_tracking",
          detail: `Not charging — ${reason}`,
          targetAmps: null,
        },
        checks,
        stateUpdates: graceReset,
      };
    }
    if (controlState.scheduledChargeActive) {
      return {
        decision: {
          action: "stop",
          reason: "solar_tracking",
          detail: `Stop — schedule ended, ${reason}`,
          targetAmps: null,
        },
        checks,
        stateUpdates: graceReset,
      };
    }

    // Start grace period if not already started
    const graceStartedAt = controlState.graceStartedAt ?? timestamp;

    const graceMs = config.gracePeriodMinutes * 60 * 1000;
    const elapsed = timestamp - graceStartedAt;
    const elapsedSec = Math.round(elapsed / 1000);
    const graceSec = Math.round(graceMs / 1000);

    checks.push(DecisionChecks.gracePeriod(
      elapsed >= graceMs,
      elapsedSec,
      graceSec,
    ));

    if (elapsed >= graceMs) {
      if (config.solarTrackingMode === "solar_grid") {
        return {
          decision: this.solarGridFallback(state, reason),
          checks,
          stateUpdates: graceReset,
        };
      }

      // Solar Only: stop charging and start cooldown
      return {
        decision: {
          action: "stop",
          reason: "grace_period",
          detail: `Stop — ${reason}, grace period expired`,
          targetAmps: null,
        },
        checks,
        stateUpdates: {
          ...graceReset,
          cooldownUntil: timestamp +
            config.cooldownPeriodMinutes * 60 * 1000,
        },
      };
    }

    // Drop to minimum amps during grace period
    if (state.chargeAmps > state.chargeAmpsMin) {
      return {
        decision: {
          action: "adjust_amps",
          reason: "grace_period",
          detail:
            `Adjust to ${state.chargeAmpsMin}A (min) — grace period active (${elapsedSec}s/${graceSec}s) — ${reason}`,
          targetAmps: state.chargeAmpsMin,
        },
        checks,
        stateUpdates: { graceStartedAt },
      };
    }

    return {
      decision: {
        action: "none",
        reason: "grace_period",
        detail: `Grace period active (${elapsedSec}s/${graceSec}s) — ${reason}`,
        targetAmps: null,
      },
      checks,
      stateUpdates: { graceStartedAt },
    };
  }

  private solarGridFallback(
    state: VehicleChargeState,
    reason: string,
  ): PipelineDecision {
    const suffix =
      `at ${state.chargeAmpsMin}A from grid — ${reason} (solar+grid mode)`;
    if (state.isCharging && state.chargeAmps === state.chargeAmpsMin) {
      return {
        action: "none",
        reason: "solar_tracking",
        detail: `Charging ${suffix}`,
        targetAmps: state.chargeAmpsMin,
      };
    }
    if (state.isCharging) {
      return {
        action: "adjust_amps",
        reason: "solar_tracking",
        detail: `Charging ${suffix}`,
        targetAmps: state.chargeAmpsMin,
      };
    }
    return {
      action: "start",
      reason: "solar_tracking",
      detail: `Start charging ${suffix}`,
      targetAmps: state.chargeAmpsMin,
    };
  }

  // ---- Min solar/excess checks ----

  private checkMinSolarGeneration(
    state: VehicleChargeState,
    config: ControllerConfig,
    energy: EnergyData,
    controlState: Readonly<VehicleControlState>,
  ): EvalResult {
    const solarKw = energy.solarProductionW / 1000;
    const checks: DecisionCheck[] = [
      DecisionChecks.minSolarGeneration(solarKw, config.minSolarGenerationKw),
    ];

    if (solarKw >= config.minSolarGenerationKw) {
      return { decision: null, checks };
    }

    // Some solar exists but below threshold — if already charging on solar,
    // let the normal tracking path handle it with grace period + cooldown
    // instead of stopping immediately. When coming out of a scheduled off-peak
    // session, do not extend charging into peak hours with twilight/low solar.
    if (
      energy.solarProductionW > 0 &&
      state.isCharging &&
      !controlState.scheduledChargeActive
    ) {
      return { decision: null, checks };
    }

    const detail = !state.isCharging
      ? "Not charging — below minimum solar generation"
      : controlState.scheduledChargeActive && energy.solarProductionW > 0
      ? `Stop — schedule ended, ${
        belowMinGenerationReason(solarKw, config.minSolarGenerationKw)
      }`
      : "Stop — no solar generation, no grace period";

    // Zero solar (nighttime) or schedule ended without min solar — stop immediately.
    return {
      decision: {
        action: state.isCharging ? "stop" : "none",
        reason: "no_solar",
        detail,
        targetAmps: null,
        suspendable: !state.isCharging,
      },
      checks,
      stateUpdates: state.isCharging
        ? { graceStartedAt: null, graceNotified: false }
        : undefined,
    };
  }

  private checkMinExcessSolar(
    state: VehicleChargeState,
    config: ControllerConfig,
    energy: EnergyData,
    controlState: Readonly<VehicleControlState>,
  ): EvalResult {
    if (config.minExcessSolarKw === null) return { decision: null, checks: [] };

    const excessKw = this.calculateExcessKw(state, config, energy);
    const checks: DecisionCheck[] = [
      DecisionChecks.minExcessSolar(excessKw, config.minExcessSolarKw),
    ];

    if (excessKw >= config.minExcessSolarKw) return { decision: null, checks };

    // Already charging on solar — let solar tracking handle it with grace period
    if (state.isCharging && !controlState.scheduledChargeActive) {
      return { decision: null, checks };
    }

    if (state.isCharging) {
      return {
        decision: {
          action: "stop",
          reason: "solar_tracking",
          detail: `Stop — schedule ended, excess solar below minimum (${
            excessKw.toFixed(1)
          } kW < ${config.minExcessSolarKw} kW)`,
          targetAmps: null,
        },
        checks,
        stateUpdates: { graceStartedAt: null, graceNotified: false },
      };
    }

    return {
      decision: {
        action: "none",
        reason: "solar_tracking",
        detail: `Not charging — excess solar below minimum (${
          excessKw.toFixed(1)
        } kW < ${config.minExcessSolarKw} kW)`,
        targetAmps: null,
      },
      checks,
    };
  }

  private calculateExcessKw(
    state: VehicleChargeState,
    config: ControllerConfig,
    energy: EnergyData,
  ): number {
    const voltage = SolarAllocator.resolveVoltage(state, energy, config);
    const phases = SolarAllocator.resolvePhases(state, config);
    const addBackW = SolarAllocator.addBackW(config, state, voltage, phases);
    return SolarAllocator.surplusW(energy, addBackW, config) / 1000;
  }

  // ---- Amp debouncing ----

  private debounceSolarAmps(
    state: VehicleChargeState,
    controlState: Readonly<VehicleControlState>,
    config: ControllerConfig,
    targetAmps: number,
    timestamp: number,
  ): DebounceResult {
    // A falling solar budget must not borrow from the grid for the upward
    // settling period. Reduce at the next control tick, including 1A changes.
    // Reset pending increases so a brief recovery still has to settle again.
    if (state.isCharging && controlState.scheduledChargeActive) {
      return { amps: targetAmps, pendingAmps: null, pendingSince: null };
    }
    if (state.isCharging && targetAmps < state.chargeAmps) {
      return { amps: targetAmps, pendingAmps: null, pendingSince: null };
    }
    const atSafeMinimum = state.isCharging &&
      state.chargeAmps === state.chargeAmpsMin;
    const controllerStartPending = controlState.solarSafeStartPending;
    const resumedBetweenPasses = controlState.prevState?.isCharging === false;

    if (atSafeMinimum && (controllerStartPending || resumedBetweenPasses)) {
      return { amps: targetAmps, pendingAmps: null, pendingSince: null };
    }
    return this.debounceAmps(
      state,
      controlState,
      config,
      targetAmps,
      timestamp,
    );
  }

  private debounceAmps(
    state: VehicleChargeState,
    controlState: Readonly<VehicleControlState>,
    config: ControllerConfig,
    targetAmps: number,
    timestamp: number,
  ): DebounceResult {
    const currentAmps = state.chargeAmps;

    // Starting from not charging — jump directly to target
    if (!state.isCharging) {
      return { amps: targetAmps, pendingAmps: null, pendingSince: null };
    }

    // No change needed
    if (targetAmps === currentAmps) {
      return { amps: targetAmps, pendingAmps: null, pendingSince: null };
    }

    // Large change — apply immediately
    if (Math.abs(targetAmps - currentAmps) > config.ampDebounceThreshold) {
      return { amps: targetAmps, pendingAmps: null, pendingSince: null };
    }

    // Small change — debounce the direction of travel rather than requiring
    // one exact target. Solar targets commonly alternate by 1A; restarting the
    // timer for every such step could otherwise hold the vehicle indefinitely.
    const pendingDelta = (controlState.pendingAmps ?? currentAmps) -
      currentAmps;
    const targetDelta = targetAmps - currentAmps;
    const samePendingDirection = controlState.pendingAmps !== null &&
      Math.sign(pendingDelta) === Math.sign(targetDelta);
    const pendingSince = samePendingDirection
      ? controlState.pendingSince ?? timestamp
      : timestamp;

    // The target has stayed on the same side of the current setting — check
    // whether that demand has lasted long enough.
    const settleSeconds = config.ampDebounceSettleSeconds ??
      config.ampDebounceSettleMinutes * 60;
    const settleMs = settleSeconds * 1000;
    const elapsed = timestamp - pendingSince;
    if (elapsed >= settleMs) {
      return { amps: targetAmps, pendingAmps: null, pendingSince: null };
    }

    return {
      amps: currentAmps,
      pendingAmps: targetAmps,
      pendingSince,
    };
  }
}

/** Reason text when solar production is under the configured minimum. */
function belowMinGenerationReason(solarKw: number, minKw: number): string {
  return `solar generation below minimum (${
    solarKw.toFixed(2)
  } kW < ${minKw} kW)`;
}

/** Reason text when available solar can't sustain the vehicle's minimum amps. */
function insufficientSolarReason(
  availableW: number,
  targetAmps: number,
  minAmps: number,
): string {
  return `insufficient solar (${
    Math.round(availableW)
  }W → ${targetAmps}A < min ${minAmps}A)`;
}
