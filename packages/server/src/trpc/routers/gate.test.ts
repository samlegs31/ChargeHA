import { describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { TRPCError } from "@trpc/server";
import { throwingMock } from "../../test-helpers/throwingMock.ts";
import { DoorBirdError } from "../../services/gate/DoorBirdClient.ts";
import type { GateAutomationService } from "../../services/gate/GateAutomationService.ts";
import { appRouter } from "../root.ts";
import { createCallerFactory, type TrpcContext } from "../trpc.ts";

const createCaller = createCallerFactory(appRouter);

describe("gateRouter tRPC procedures", () => {
  it("exposes status, toggles setEnabled, and maps DoorBirdError in openManual", async () => {
    let enabledState = true;
    const mockGateService = throwingMock<GateAutomationService>(
      "GateAutomationService",
      {
        getStatus: () =>
          Promise.resolve({
            enabled: enabledState,
            dryRun: true,
            doorbirdConfigured: true,
            cooldownSeconds: 90,
            cooldownRemainingSeconds: 0,
            lastTrigger: null,
            recentTriggers: [],
            vehicles: [],
          }),
        setEnabled: (enabled: boolean) => {
          enabledState = enabled;
          return Promise.resolve({
            enabled: enabledState,
            dryRun: true,
            doorbirdConfigured: true,
            cooldownSeconds: 90,
            cooldownRemainingSeconds: 0,
            lastTrigger: null,
            recentTriggers: [],
            vehicles: [],
          });
        },
        openManual: () =>
          Promise.reject(
            new DoorBirdError("NOT_CONFIGURED", "DoorBird not configured"),
          ),
      },
    );

    const caller = createCaller(
      throwingMock<TrpcContext>("TrpcContext", {
        gateService: mockGateService,
      }),
    );

    const initial = await caller.gate.status();
    expect(initial.enabled).toBe(true);
    expect(initial.dryRun).toBe(true);

    const toggled = await caller.gate.setEnabled({ enabled: false });
    expect(toggled.enabled).toBe(false);

    await expect(caller.gate.openManual()).rejects.toThrow(TRPCError);
  });
});
