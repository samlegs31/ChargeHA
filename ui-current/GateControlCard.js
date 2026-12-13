// Minimalist Apple/Tesla-inspired Gate Automation card integrated into the
// E.V. Solar home dashboard bundle using existing React (`h`), JSX (`s`),
// Radix Card (`D`), Toast (`O`), language hook (`useEvLang`), and tRPC (`m`).
function EVGateControlCard() {
  const lang = useEvLang();
  const fr = lang === "fr";
  const { addToast } = O();
  const utils = m.useUtils();
  const query = m.gate.status.useQuery(void 0, {
    staleTime: 4000,
    refetchInterval: 8000,
    retry: 1,
  });

  const [cooldownLeft, setCooldownLeft] = h.useState(0);
  const serverCooldown = query.data?.cooldownRemainingSeconds ?? 0;

  h.useEffect(() => {
    setCooldownLeft(serverCooldown);
    if (serverCooldown <= 0) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const next = Math.max(0, serverCooldown - elapsed);
      setCooldownLeft(next);
      if (next <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [serverCooldown, query.dataUpdatedAt]);

  const toggleMutation = m.gate.setEnabled.useMutation({
    onSuccess: (nextStatus) => {
      utils.gate.status.setData(void 0, nextStatus);
    },
    onError: (err) => {
      const cur = getEvLang();
      addToast(
        (err?.message ? trBackend(err.message, cur) : "") ||
          (cur === "fr"
            ? "Impossible de modifier l'automatisation du portail"
            : "Unable to update gate automation"),
        "error",
      );
    },
  });

  const openMutation = m.gate.openManual.useMutation({
    onSuccess: (res) => {
      const cur = getEvLang();
      if (typeof res?.cooldownRemainingSeconds === "number") {
        setCooldownLeft(res.cooldownRemainingSeconds);
      }
      utils.gate.status.invalidate();
      if (res?.triggered) {
        addToast(
          res.dryRun
            ? (cur === "fr"
              ? "Simulation : ouverture du portail journalisée (Dry-Run)"
              : "Dry-run: gate opening logged without relay action")
            : (cur === "fr"
              ? "Ouverture du portail déclenchée"
              : "Gate opening triggered"),
          "success",
        );
      } else if (res?.ignoredReason === "cooldown") {
        addToast(
          cur === "fr"
            ? `Sécurité anti-rebond active (${res.cooldownRemainingSeconds} s)`
            : `Safety cooldown active (${res.cooldownRemainingSeconds}s)`,
          "info",
        );
      }
    },
    onError: (err) => {
      const cur = getEvLang();
      addToast(
        (err?.message ? trBackend(err.message, cur) : "") ||
          (cur === "fr"
            ? "Échec de la commande DoorBird"
            : "DoorBird gate command failed"),
        "error",
      );
    },
  });

  if (query.isLoading && !query.data) return null;
  if (query.isError && !query.data) return null;
  const data = query.data;
  if (!data) return null;

  const enabled = Boolean(data.enabled);
  const dryRun = Boolean(data.dryRun);
  const inCooldown = cooldownLeft > 0;
  const manualDisabled = inCooldown || openMutation.isPending ||
    (!dryRun && !data.doorbirdConfigured);

  const reasonLabel = (reason) => {
    if (reason === "departure") return fr ? "Départ" : "Departure";
    if (reason === "arrival") return fr ? "Arrivée" : "Arrival";
    return fr ? "Manuel" : "Manual";
  };

  const formatTriggerTime = (iso) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      const now = new Date();
      const sameDay = d.toDateString() === now.toDateString();
      const timeStr = d.toLocaleTimeString(fr ? "fr-FR" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      });
      if (sameDay) return timeStr;
      const dateStr = d.toLocaleDateString(fr ? "fr-FR" : "en-GB", {
        day: "2-digit",
        month: "2-digit",
      });
      return `${dateStr} ${timeStr}`;
    } catch {
      return "";
    }
  };

  const last = data.lastTrigger;
  const lastSummary = last
    ? `${formatTriggerTime(last.timestamp)} · ${last.vehicleName} (${
      reasonLabel(last.reason)
    })${last.dryRun ? " [Dry-Run]" : ""}`
    : (fr ? "Aucun déclenchement récent" : "No recent trigger");

  return s.jsx(D, {
    "data-testid": "gate-control-card",
    children: s.jsxs("div", {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 12,
      },
      children: [
        s.jsxs("div", {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          },
          children: [
            s.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 10,
                minWidth: 0,
              },
              children: [
                s.jsx("span", {
                  "aria-hidden": "true",
                  style: {
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    background: enabled
                      ? "var(--green-a3, rgba(48, 164, 108, 0.14))"
                      : "var(--gray-a3)",
                    color: enabled ? "var(--green-11)" : "var(--gray-10)",
                    transition: "background 160ms ease, color 160ms ease",
                  },
                  children: s.jsxs("svg", {
                    width: 18,
                    height: 18,
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    strokeWidth: 1.9,
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                    children: [
                      s.jsx("rect", { x: 3, y: 5, width: 8, height: 14, rx: 1.5 }),
                      s.jsx("rect", { x: 13, y: 5, width: 8, height: 14, rx: 1.5 }),
                      s.jsx("path", { d: "M7 9v6M17 9v6" }),
                    ],
                  }),
                }),
                s.jsxs("div", {
                  style: { minWidth: 0 },
                  children: [
                    s.jsxs("div", {
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      },
                      children: [
                        s.jsx("strong", {
                          style: {
                            fontSize: 15,
                            fontWeight: 600,
                            letterSpacing: "-0.01em",
                            color: "var(--gray-12)",
                          },
                          children: fr ? "Portail automatique" : "Automatic Gate",
                        }),
                        dryRun && s.jsx("span", {
                          style: {
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 7px",
                            borderRadius: 999,
                            background: "var(--amber-a3)",
                            color: "var(--amber-11)",
                            letterSpacing: "0.02em",
                          },
                          children: "DRY-RUN",
                        }),
                      ],
                    }),
                    s.jsx("div", {
                      style: {
                        fontSize: 12,
                        color: "var(--gray-11)",
                        marginTop: 2,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      },
                      children: lastSummary,
                    }),
                  ],
                }),
              ],
            }),
            s.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginLeft: "auto",
              },
              children: [
                s.jsx("button", {
                  type: "button",
                  "data-testid": "gate-manual-open-button",
                  disabled: manualDisabled,
                  onClick: () => openMutation.mutate(),
                  style: {
                    cursor: manualDisabled ? "not-allowed" : "pointer",
                    opacity: manualDisabled ? 0.62 : 1,
                    minHeight: 36,
                    padding: "0 13px",
                    borderRadius: 10,
                    border: "1px solid var(--gray-a6, var(--gray-6))",
                    background: "var(--gray-a3)",
                    color: "var(--gray-12)",
                    font: "inherit",
                    fontSize: 13,
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                    transition: "opacity 150ms ease, background 150ms ease",
                  },
                  children: openMutation.isPending
                    ? (fr ? "Ouverture…" : "Opening…")
                    : inCooldown
                    ? (fr ? `Sécurité · ${cooldownLeft} s` : `Cooldown · ${cooldownLeft}s`)
                    : (fr ? "Ouvrir le portail" : "Open gate"),
                }),
                s.jsx("button", {
                  type: "button",
                  role: "switch",
                  "data-testid": "gate-automation-toggle",
                  "aria-checked": enabled,
                  "aria-label": fr
                    ? "Activer l'ouverture automatique du portail"
                    : "Enable automatic gate opening",
                  disabled: toggleMutation.isPending,
                  onClick: () => toggleMutation.mutate({ enabled: !enabled }),
                  style: {
                    position: "relative",
                    width: 46,
                    height: 28,
                    padding: 2,
                    borderRadius: 999,
                    border: "none",
                    cursor: toggleMutation.isPending ? "wait" : "pointer",
                    background: enabled ? "var(--green-9)" : "var(--gray-a5, var(--gray-6))",
                    transition: "background 180ms ease",
                    flexShrink: 0,
                  },
                  children: s.jsx("span", {
                    "aria-hidden": "true",
                    style: {
                      display: "block",
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      background: "#ffffff",
                      boxShadow: "0 1px 3px rgba(0, 0, 0, 0.25)",
                      transform: enabled ? "translateX(18px)" : "translateX(0px)",
                      transition: "transform 180ms cubic-bezier(0.2, 0.85, 0.32, 1.1)",
                    },
                  }),
                }),
              ],
            }),
          ],
        }),
        data.vehicles && data.vehicles.length > 0 && s.jsx("div", {
          style: {
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            paddingTop: 10,
            borderTop: "1px solid var(--gray-a4, var(--gray-4))",
          },
          children: data.vehicles.map((veh) =>
            s.jsxs("span", {
              key: veh.vehicleId,
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                padding: "4px 10px",
                borderRadius: 999,
                background: "var(--gray-a3)",
                color: "var(--gray-12)",
              },
              children: [
                s.jsx("span", {
                  "aria-hidden": "true",
                  style: {
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: veh.atHome ? "var(--green-9)" : "var(--gray-9)",
                  },
                }),
                s.jsx("strong", {
                  style: { fontWeight: 500 },
                  children: veh.name,
                }),
                s.jsx("span", {
                  style: { color: "var(--gray-11)" },
                  children: `· ${
                    veh.atHome
                      ? (fr ? "Maison" : "Home")
                      : (fr ? "Extérieur" : "Away")
                  }${
                    veh.keyPaired === false
                      ? (fr ? " (clé à appairer)" : " (pair key)")
                      : ""
                  }`,
                }),
              ],
            }, veh.vehicleId)
          ),
        }),
      ],
    }),
  });
}
