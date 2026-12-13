import { describe, it } from "@std/testing/bdd";
import { expect } from "@std/expect";
import { Logger } from "../../lib/Logger.ts";
import {
  normalizeTelemetryGear,
  parseFleetTelemetryMqttMessage,
  TelemetryMqttReceiver,
  type TelemetrySignalEvent,
} from "./TelemetryMqttReceiver.ts";

function encodeMqttString(str: string): Uint8Array {
  const bytes = new TextEncoder().encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >>> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeRemainingLength(len: number): Uint8Array {
  const bytes: number[] = [];
  let x = len;
  do {
    let encoded = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) encoded |= 0x80;
    bytes.push(encoded);
  } while (x > 0);
  return new Uint8Array(bytes);
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function buildConnectPacket(
  clientId: string,
  username: string,
  password: string,
): Uint8Array {
  const proto = encodeMqttString("MQTT");
  const header = new Uint8Array([0x04, 0xc2, 0x00, 0x1e]); // v3.1.1, user+pass+clean, keepalive 30s
  const body = concatBytes(
    proto,
    header,
    encodeMqttString(clientId),
    encodeMqttString(username),
    encodeMqttString(password),
  );
  return concatBytes(
    new Uint8Array([0x10]),
    encodeRemainingLength(body.length),
    body,
  );
}

function buildPublishQos1Packet(
  topic: string,
  payloadJson: string,
  packetId: number,
): Uint8Array {
  const topicBytes = encodeMqttString(topic);
  const pktId = new Uint8Array([(packetId >>> 8) & 0xff, packetId & 0xff]);
  const payload = new TextEncoder().encode(payloadJson);
  const body = concatBytes(topicBytes, pktId, payload);
  return concatBytes(
    new Uint8Array([0x32]), // PUBLISH, QoS 1
    encodeRemainingLength(body.length),
    body,
  );
}

describe("TelemetryMqttReceiver & Fleet Telemetry signal parser", () => {
  it("normalizes ShiftState enums, mph->km/h speeds, and GPS coordinates", () => {
    expect(normalizeTelemetryGear("ShiftStateP")).toBe("P");
    expect(normalizeTelemetryGear("ShiftStateD")).toBe("D");
    expect(normalizeTelemetryGear("ShiftStateR")).toBe("R");
    expect(normalizeTelemetryGear("P")).toBe("P");
    expect(normalizeTelemetryGear("ShiftStateInvalid")).toBeNull();
    expect(normalizeTelemetryGear(null)).toBeNull();

    const speedEv = parseFleetTelemetryMqttMessage(
      "evsolar/5YJ3E1EA1PF000001/v/VehicleSpeed",
      JSON.stringify(10),
      "evsolar",
      1000,
    );
    expect(speedEv).toEqual({
      type: "speed",
      vin: "5YJ3E1EA1PF000001",
      speedMph: 10,
      speedKmh: 16.09,
      receivedAtMs: 1000,
    });

    // Reject null-island (0, 0) GPS glitch
    expect(
      parseFleetTelemetryMqttMessage(
        "evsolar/5YJ3E1EA1PF000001/v/Location",
        JSON.stringify({ latitude: 0, longitude: 0 }),
        "evsolar",
      ),
    ).toBeNull();
  });

  it("authenticates MQTT v3.1.1 CONNECT, acknowledges QoS 1 PUBLISH with PUBACK, and emits signals", async () => {
    const received: TelemetrySignalEvent[] = [];
    const receiver = new TelemetryMqttReceiver({
      hostname: "127.0.0.1",
      port: 0,
      topicBase: "evsolar",
      username: "fleet",
      password: "secret-mqtt-pass",
      logger: new Logger("MqttTest", "error"),
      onSignal: (ev) => {
        received.push(ev);
      },
    });

    const port = receiver.start();
    try {
      // 1. Bad password must receive CONNACK 0x05
      const badConn = await Deno.connect({ hostname: "127.0.0.1", port });
      await badConn.write(buildConnectPacket("bad-client", "fleet", "wrong"));
      const badAck = new Uint8Array(4);
      await badConn.read(badAck);
      expect(Array.from(badAck)).toEqual([0x20, 0x02, 0x00, 0x05]);
      badConn.close();

      // 2. Valid credentials -> CONNACK 0x00 + QoS 1 PUBLISH -> PUBACK + PINGRESP
      const conn = await Deno.connect({ hostname: "127.0.0.1", port });
      await conn.write(
        buildConnectPacket("fleet-telemetry", "fleet", "secret-mqtt-pass"),
      );
      const connAck = new Uint8Array(4);
      await conn.read(connAck);
      expect(Array.from(connAck)).toEqual([0x20, 0x02, 0x00, 0x00]);

      await conn.write(
        buildPublishQos1Packet(
          "evsolar/5YJ3E1EA1PF000001/v/Gear",
          JSON.stringify("ShiftStateR"),
          42,
        ),
      );
      const pubAck = new Uint8Array(4);
      await conn.read(pubAck);
      expect(Array.from(pubAck)).toEqual([0x40, 0x02, 0x00, 42]);

      await conn.write(new Uint8Array([0xc0, 0x00])); // PINGREQ
      const pingResp = new Uint8Array(2);
      await conn.read(pingResp);
      expect(Array.from(pingResp)).toEqual([0xd0, 0x00]);

      await conn.write(new Uint8Array([0xe0, 0x00])); // DISCONNECT
      conn.close();

      expect(received.length).toBe(1);
      expect(received[0]).toMatchObject({
        type: "gear",
        vin: "5YJ3E1EA1PF000001",
        gear: "R",
      });
    } finally {
      await receiver.stop();
    }
  });

  it("parses all 12 Tesla Fleet Telemetry charging fields accurately", () => {
    const vin = "5YJ3E1EA1PF000001";
    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/DetailedChargeState`,
        JSON.stringify("DetailedChargeStateCharging"),
        "evsolar",
        1000,
      ),
    ).toEqual({
      type: "charging",
      vin,
      field: "DetailedChargeState",
      update: { detailedChargeState: "Charging" },
      receivedAtMs: 1000,
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/DetailedChargeState`,
        JSON.stringify("DetailedChargeStateUnknown"),
        "evsolar",
        1000,
      ),
    ).toBeNull();

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/BatteryLevel`,
        "72.6",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "BatteryLevel",
      update: { batteryLevel: 73 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargeLimitSoc`,
        "80",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ChargeLimitSoc",
      update: { chargeLimit: 80 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargeAmps`,
        "14",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ChargeAmps",
      update: { chargeAmpsActual: 14 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargeCurrentRequest`,
        "16",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ChargeCurrentRequest",
      update: { chargeAmpsRequested: 16 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargeCurrentRequestMax`,
        "32",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ChargeCurrentRequestMax",
      update: { chargeAmpsMax: 32 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ACChargingPower`,
        "3.68",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ACChargingPower",
      update: { acChargingPowerKw: 3.68 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargerVoltage`,
        "231.4",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ChargerVoltage",
      update: { chargerVoltage: 231 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargerPhases`,
        "0",
        "evsolar",
        1000,
      ),
    ).toBeNull();
    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargerPhases`,
        "1",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ChargerPhases",
      update: { chargerPhases: 1 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ChargePortDoorOpen`,
        "true",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ChargePortDoorOpen",
      update: { chargePortOpen: true },
    });

    // TimeToFullCharge is reported in hours -> converted to minutes
    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/TimeToFullCharge`,
        "1.5",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "TimeToFullCharge",
      update: { minutesToFull: 90 },
    });

    expect(
      parseFleetTelemetryMqttMessage(
        `evsolar/${vin}/v/ACChargingEnergyIn`,
        "12.345",
        "evsolar",
        1000,
      ),
    ).toMatchObject({
      type: "charging",
      field: "ACChargingEnergyIn",
      update: { energyAddedKwh: 12.35 },
    });
  });
});
