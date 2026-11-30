## 2026-11-30T01:32:55Z — teamlead [t1]

Constitution v1.0.0: refactor incrementale; compatibilità dei dati come vincolo; solo test sintetici; nessuna dichiarazione probatoria o di dB SPL certificati. Attenzione: il piano precedente `.github/modernize/noise-diary-quality-plan-20261109/plan.md` impone scope solo locale, in conflitto con audit e requisiti Neon attuali; `package.json` non dichiara Ionic e va verificato prima delle decisioni implementative. Lint/test/build/E2E non verificati per dipendenze mancanti: stabilizzare l’ambiente prima di implementare o fare push.

## 2026-11-30T02:20:09Z — dba [t2.1]

Privacy/security gate escalation: t2.1 reports both t2 HIGH findings remain open, and states plan export, cloud persistence, sharing, and AI expansion must stay out of scope until key ownership, legacy migration/recovery, synthetic round-trip tests, and human privacy/security review are approved. Preserve these as unresolved risks in the t2 gate; do not treat t2.1 as closing them.
