import { z } from "zod";
import { ServiceError } from "../../lib/ServiceError.ts";
import { DoorBirdError } from "../../services/gate/DoorBirdClient.ts";
import { publicProcedure, router } from "../trpc.ts";

export const gateRouter = router({
  status: publicProcedure.query(async ({ ctx }) => {
    return await ctx.gateService.getStatus();
  }),

  setEnabled: publicProcedure
    .input(z.object({ enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      return await ctx.gateService.setEnabled(input.enabled);
    }),

  openManual: publicProcedure.mutation(async ({ ctx }) => {
    try {
      return await ctx.gateService.openManual();
    } catch (err) {
      if (err instanceof DoorBirdError) {
        const code = err.code === "NOT_CONFIGURED" ||
            err.code === "NON_LAN_TARGET" ||
            err.code === "INVALID_RELAY"
          ? "PRECONDITION_FAILED"
          : "INTERNAL_SERVER_ERROR";
        throw new ServiceError(err.message, code, { cause: err });
      }
      throw err;
    }
  }),

  syncTelemetry: publicProcedure.mutation(async ({ ctx }) => {
    return await ctx.gateService.syncFleetTelemetry();
  }),
});
