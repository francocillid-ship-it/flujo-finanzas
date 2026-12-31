import { describe, expect, it } from "vitest";
import { formatMoney, parseMoneyInput, splitInstallments, toFixed2 } from "@/lib/money";
import { parseWorkshopOrder } from "@/lib/workshop/parser";
import { computeAllocationProposal } from "@/lib/allocation/engine";
import { computeCashForecast, computeLaborDistribution } from "@/lib/forecast/engine";

describe("money utilities (decimal-safe, es-AR)", () => {
  it("parses Argentine and standard formats accurately", () => {
    expect(parseMoneyInput("$ 1.234.567,89")?.toFixed(2)).toBe("1234567.89");
    expect(parseMoneyInput("485280")?.toFixed(2)).toBe("485280.00");
    expect(parseMoneyInput("19500,5")?.toFixed(2)).toBe("19500.50");
    expect(parseMoneyInput("205.950")?.toFixed(2)).toBe("205950.00");
  });

  it("formats ARS and USD with es-AR conventions", () => {
    expect(formatMoney("1234567.89", "ARS")).toBe("$\u00A01.234.567,89");
    expect(formatMoney("500", "USD")).toBe("US$\u00A0500,00");
  });

  it("splits installments without losing cents", () => {
    const parts = splitInstallments("100000.00", 3).map((d) => d.toFixed(2));
    expect(parts).toEqual(["33333.33", "33333.33", "33333.34"]);
  });
});

describe("workshop parser (real schema verified in Phase A)", () => {
  it("handles real parts-first partial payment case (8837c2c3)", () => {
    const parsed = parseWorkshopOrder(
      {
        id: "8837c2c3-05ef-4901-829c-c75110453fba",
        taller_id: "f4fad490-7fd2-4042-8f0d-a249038b1117",
        descripcion: "Service completo",
        status: "Finalizado",
        costo_estimado: "485280.00",
        costo_mano_de_obra: "300000.00",
        partes: [
          { nombre: "Aceite", cantidad: 1, precioUnitario: 65000, isService: false, isCategory: false, clientPaidDirectly: false },
          { nombre: "Filtro aceite", cantidad: 1, precioUnitario: 12600, isService: false, isCategory: false, clientPaidDirectly: false },
          { nombre: "Filtro aire", cantidad: 1, precioUnitario: 13400, isService: false, isCategory: false, clientPaidDirectly: false },
          { nombre: "Filtro habitáculo", cantidad: 1, precioUnitario: 8280, isService: false, isCategory: false, clientPaidDirectly: false },
          { nombre: "Aceite caja", cantidad: 1, precioUnitario: 62000, isService: false, isCategory: false, clientPaidDirectly: false },
          { nombre: "Refrigerante", cantidad: 1, precioUnitario: 24000, isService: false, isCategory: false, clientPaidDirectly: false },
          { nombre: "Mano de obra", cantidad: 1, precioUnitario: 300000, isService: true, isCategory: false, clientPaidDirectly: false },
          { nombre: "__PAGO_REGISTRADO__", cantidad: 1, precioUnitario: 185280, paymentType: "items", fecha: "2026-09-01T21:30:38.274Z" },
        ],
      },
      "parts_first"
    );

    expect(parsed.parts_workshop_billed).toBe("185280.00");
    expect(parsed.labor_billed).toBe("300000.00");
    expect(parsed.total_paid).toBe("185280.00");
    expect(parsed.payments).toHaveLength(1);
    // Entire $185.280 payment reimbursed parts; personal labor collected is $0!
    expect(parsed.payments[0]?.parts_amount).toBe("185280.00");
    expect(parsed.payments[0]?.labor_amount).toBe("0.00");
    expect(parsed.outstanding_labor).toBe("300000.00");
  });

  it("ignores category headers, excludes clientPaidDirectly parts, and falls back from NULL costo_mano_de_obra", () => {
    const parsed = parseWorkshopOrder(
      {
        id: "test-order-2",
        taller_id: "f4fad490-7fd2-4042-8f0d-a249038b1117",
        status: "Finalizado",
        costo_estimado: "594733.00",
        costo_mano_de_obra: null,
        partes: [
          { nombre: "Sección motor", cantidad: 1, precioUnitario: 999999, isCategory: true },
          { nombre: "Repuesto cliente", cantidad: 1, precioUnitario: 88000, isService: false, clientPaidDirectly: true },
          { nombre: "Repuesto taller", cantidad: 1, precioUnitario: 131733, isService: false, clientPaidDirectly: false },
          { nombre: "Mano de obra", cantidad: 1, precioUnitario: 375000, isService: true, clientPaidDirectly: false },
          { nombre: "__PAGO_REGISTRADO__", cantidad: 1, precioUnitario: 506733, paymentType: "items", fecha: "2026-10-15T12:00:00.000Z" },
        ],
      },
      "parts_first"
    );

    expect(parsed.parts_client_direct).toBe("88000.00");
    expect(parsed.parts_workshop_billed).toBe("131733.00");
    expect(parsed.labor_billed).toBe("375000.00");
    expect(parsed.billable_total).toBe("506733.00");
    expect(parsed.has_anomaly).toBe(true);
    expect(parsed.payments[0]?.labor_amount).toBe("375000.00");
    expect(parsed.payments[0]?.parts_amount).toBe("131733.00");
    expect(parsed.outstanding_total).toBe("0.00");
  });

  it("generates deterministic external_payment_id on repeated syncs and distinguishes duplicate entries", () => {
    const raw = {
      id: "dup-job",
      taller_id: "f4fad490-7fd2-4042-8f0d-a249038b1117",
      status: "Finalizado",
      costo_estimado: "200000",
      partes: [
        { nombre: "Mano de obra", cantidad: 1, precioUnitario: 200000, isService: true },
        { nombre: "__PAGO_REGISTRADO__", cantidad: 1, precioUnitario: 100000, paymentType: "labor", fecha: "2026-11-01T15:00:00.000Z" },
        { nombre: "__PAGO_REGISTRADO__", cantidad: 1, precioUnitario: 100000, paymentType: "labor", fecha: "2026-11-01T15:00:00.000Z" },
      ],
    };

    const run1 = parseWorkshopOrder(raw);
    const run2 = parseWorkshopOrder(raw);

    expect(run1.payments).toHaveLength(2);
    expect(run1.payments[0]?.external_payment_id).not.toBe(run1.payments[1]?.external_payment_id);
    expect(run1.payments[0]?.external_payment_id).toBe(run2.payments[0]?.external_payment_id);
    expect(run1.payments[1]?.external_payment_id).toBe(run2.payments[1]?.external_payment_id);
  });

  it("reconciles rounding remainder on final payment in pro_rata mode", () => {
    const parsed = parseWorkshopOrder(
      {
        id: "prorata-job",
        taller_id: "t1",
        status: "Finalizado",
        costo_estimado: "300.00",
        partes: [
          { nombre: "Repuesto", cantidad: 1, precioUnitario: 200, isService: false },
          { nombre: "MO", cantidad: 1, precioUnitario: 100, isService: true },
          { nombre: "__PAGO_REGISTRADO__", cantidad: 1, precioUnitario: 100, paymentType: "items", fecha: "2026-10-01T12:00:00.000Z" },
          { nombre: "__PAGO_REGISTRADO__", cantidad: 1, precioUnitario: 100, paymentType: "items", fecha: "2026-10-02T12:00:00.000Z" },
          { nombre: "__PAGO_REGISTRADO__", cantidad: 1, precioUnitario: 100, paymentType: "items", fecha: "2026-10-03T12:00:00.000Z" },
        ],
      },
      "pro_rata"
    );

    const laborSum = parsed.payments.reduce((acc, p) => acc + Number(p.labor_amount), 0);
    expect(toFixed2(laborSum)).toBe("100.00");
  });
});

describe("automatic income allocation engine", () => {
  it("prioritizes commitment shortfall, respects target cap, and keeps total <= income", () => {
    const proposal = computeAllocationProposal({
      incomeAmount: "1000000.00",
      currency: "ARS",
      upcomingCommitments30d: "400000.00",
      funds: [
        { id: "f-comm", name: "Compromisos del mes", currency: "ARS", current_balance: "150000", target_amount: null, max_cap_amount: null, fund_type: "commitments" },
        { id: "f-emg", name: "Fondo de emergencia", currency: "ARS", current_balance: "900000", target_amount: "1000000", max_cap_amount: "1000000", fund_type: "emergency" },
        { id: "f-sav", name: "Ahorro general", currency: "ARS", current_balance: "0", target_amount: null, max_cap_amount: null, fund_type: "savings" },
      ],
      rules: [
        {
          id: "r1", name: "Cubrir compromisos", fund_id: "f-comm", fund_name: "Compromisos del mes",
          currency: "ARS", rule_type: "conditional", value: 0, percentage_base: "gross", priority: 10,
          condition_config: { cover_upcoming_commitments: true }, is_active: true,
        },
        {
          id: "r2", name: "Emergencia", fund_id: "f-emg", fund_name: "Fondo de emergencia",
          currency: "ARS", rule_type: "percentage", value: 25, percentage_base: "gross", priority: 20,
          condition_config: { respect_fund_target: true }, is_active: true,
        },
        {
          id: "r3", name: "Ahorro", fund_id: "f-sav", fund_name: "Ahorro general",
          currency: "ARS", rule_type: "percentage", value: 20, percentage_base: "remaining", priority: 30,
          is_active: true,
        },
      ],
    });

    expect(proposal.items).toEqual([
      expect.objectContaining({ fund_id: "f-comm", suggested_amount: "250000.00" }),
      // 25% of 1M = 250k, capped to 100k because fund already has 900k of 1M cap!
      expect.objectContaining({ fund_id: "f-emg", suggested_amount: "100000.00" }),
      // 20% of remaining (1M - 350k = 650k) = 130k
      expect.objectContaining({ fund_id: "f-sav", suggested_amount: "130000.00" }),
    ]);
    expect(proposal.allocated_total).toBe("480000.00");
    expect(proposal.unallocated_remainder).toBe("520000.00");
  });
});

describe("irregular cash flow forecast engine", () => {
  it("computes P25/median/P75 correctly and never mixes pending labor into starting balance", () => {
    const history = [
      { monthKey: "2026-01", laborCollected: "600000" },
      { monthKey: "2026-02", laborCollected: "1000000" },
      { monthKey: "2026-03", laborCollected: "1400000" },
      { monthKey: "2026-04", laborCollected: "2600000" },
      { monthKey: "2026-05", laborCollected: "3800000" },
    ];
    const stats = computeLaborDistribution(history);
    expect(stats.p25).toBe("1000000.00");
    expect(stats.median).toBe("1400000.00");
    expect(stats.p75).toBe("2600000.00");

    const fc = computeCashForecast({
      startDate: "2026-12-31",
      horizonDays: 30,
      startingLiquidBalance: "500000",
      currency: "ARS",
      historicalMonthlyLabor: history,
      pendingWorkshopLabor: "300000",
      scheduledItems: [
        {
          id: "rent",
          name: "Alquiler",
          amount: "550000",
          currency: "ARS",
          itemType: "recurring_expense",
          frequency: "monthly",
          nextDueDate: "2027-01-10",
          isMandatory: true,
        },
      ],
    });

    expect(fc.startingLiquidBalance).toBe("500000.00");
    expect(fc.series[0]?.conservative).toBe(500000);
    // Conservative = 500k + 1M - 550k = 950k (0% of pending)
    expect(fc.scenarios.conservative.projectedEndBalance).toBe("950000.00");
    // Normal = 500k + 1.4M + 150k (50% pending) - 550k = 1.5M
    expect(fc.scenarios.normal.projectedEndBalance).toBe("1500000.00");
  });
});
