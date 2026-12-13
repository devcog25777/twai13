import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isCancellableStatus, parseOrderBook, parsePositions, toAngelCancelOrder, toAngelPlaceOrder, varietyFor, type LiveOrder } from "@/lib/brokers/angel-orders";
import { AngelAdapter } from "@/lib/brokers/angel";

const base: LiveOrder = {
  exchange: "NSE",
  tradingsymbol: "SBIN-EQ",
  symboltoken: "3045",
  side: "BUY",
  orderType: "LIMIT",
  product: "INTRADAY",
  duration: "DAY",
  quantity: 1,
  price: 194.5,
  triggerPrice: 0,
};

describe("Angel One order mapping (docs: smartapi.angelbroking.com/docs/Orders)", () => {
  it("maps a limit order to the documented placeOrder body, all values as strings", () => {
    expect(toAngelPlaceOrder(base)).toEqual({
      variety: "NORMAL",
      tradingsymbol: "SBIN-EQ",
      symboltoken: "3045",
      transactiontype: "BUY",
      exchange: "NSE",
      ordertype: "LIMIT",
      producttype: "INTRADAY",
      duration: "DAY",
      price: "194.5",
      triggerprice: "0",
      squareoff: "0",
      stoploss: "0",
      quantity: "1",
    });
  });

  it("zeroes the price on market orders", () => {
    const b = toAngelPlaceOrder({ ...base, orderType: "MARKET", price: 200 });
    expect(b.price).toBe("0");
    expect(b.variety).toBe("NORMAL");
  });

  it("uses the STOPLOSS variety and triggerprice for stop-loss orders", () => {
    const b = toAngelPlaceOrder({ ...base, side: "SELL", orderType: "STOPLOSS_LIMIT", price: 180, triggerPrice: 181.25, product: "DELIVERY" });
    expect(b).toMatchObject({ variety: "STOPLOSS", ordertype: "STOPLOSS_LIMIT", transactiontype: "SELL", producttype: "DELIVERY", price: "180", triggerprice: "181.25" });
    const m = toAngelPlaceOrder({ ...base, orderType: "STOPLOSS_MARKET", price: 180, triggerPrice: 181 });
    expect(m).toMatchObject({ variety: "STOPLOSS", price: "0", triggerprice: "181" });
    expect(varietyFor("MARKET")).toBe("NORMAL");
  });

  it("sanitises and truncates the order tag below 20 characters", () => {
    expect(toAngelPlaceOrder(base, "twai 12345678901234567890!").ordertag).toBe("twai123456789012345");
  });

  it("maps cancel to { variety, orderid }", () => {
    expect(toAngelCancelOrder("201020000000080")).toEqual({ variety: "NORMAL", orderid: "201020000000080" });
    expect(toAngelCancelOrder("1", "STOPLOSS")).toEqual({ variety: "STOPLOSS", orderid: "1" });
  });

  it("parses the documented order book row", () => {
    const [o] = parseOrderBook([
      { variety: "NORMAL", ordertype: "LIMIT", producttype: "INTRADAY", duration: "DAY", price: "194.00", triggerprice: "0", quantity: "1", tradingsymbol: "SBIN-EQ", transactiontype: "BUY", exchange: "NSE", symboltoken: null, averageprice: "0", filledshares: "0", unfilledshares: "1", orderid: 201020000000080 as unknown as string, text: "", status: "cancelled", orderstatus: "cancelled", updatetime: "20-Oct-2020 13:10:59", uniqueorderid: "34reqfachdfih" },
    ]);
    expect(o).toMatchObject({ orderId: "201020000000080", price: 194, quantity: 1, pending: 1, status: "cancelled", cancellable: false, symboltoken: null, message: null });
    expect(parseOrderBook(null)).toEqual([]);
  });

  it("treats only complete, cancelled and rejected as final", () => {
    expect(isCancellableStatus("open")).toBe(true);
    expect(isCancellableStatus("trigger pending")).toBe(true);
    expect(isCancellableStatus("Complete")).toBe(false);
    expect(isCancellableStatus("rejected")).toBe(false);
    expect(isCancellableStatus("")).toBe(false);
  });

  it("parses positions and derives day P&L", () => {
    const [open, flat, unknown] = parsePositions([
      { exchange: "NSE", symboltoken: "2885", producttype: "DELIVERY", tradingsymbol: "RELIANCE-EQ", buyqty: "1", sellqty: "0", buyamount: "2235.80", sellamount: "0", netqty: "1", avgnetprice: "2235.80", ltp: "2200" },
      { exchange: "NSE", symboltoken: "3045", producttype: "INTRADAY", tradingsymbol: "SBIN-EQ", buyamount: "1000", sellamount: "1100", netqty: "0" },
      { exchange: "NSE", symboltoken: "1", producttype: "INTRADAY", tradingsymbol: "X-EQ", buyamount: "100", sellamount: "0", netqty: "1" },
    ]);
    expect(open!.pnl).toBeCloseTo(-35.8);
    expect(flat!.pnl).toBe(100);
    expect(unknown!.pnl).toBeNull();
  });
});

describe("AngelAdapter order calls (mocked fetch)", () => {
  const session = { accessToken: "jwt-abc", userId: "A123", userName: "Test", expiresAt: Date.now() + 3600_000 };
  const fetchMock = vi.fn();
  beforeEach(() => {
    process.env.ANGEL_API_KEY = "key-1";
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    delete process.env.ANGEL_API_KEY;
  });
  const ok = (data: unknown) => new Response(JSON.stringify({ status: true, message: "SUCCESS", errorcode: "", data }), { status: 200 });

  it("POSTs placeOrder with auth headers and the mapped body", async () => {
    fetchMock.mockResolvedValueOnce(ok({ script: "SBIN-EQ", orderid: "200910000000111", uniqueorderid: "u1" }));
    const r = await new AngelAdapter().placeOrder(session, base, "twai7");
    expect(r).toMatchObject({ orderId: "200910000000111", uniqueOrderId: "u1" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://apiconnect.angelone.in/rest/secure/angelbroking/order/v1/placeOrder");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer jwt-abc");
    expect(init.headers["X-PrivateKey"]).toBe("key-1");
    expect(JSON.parse(init.body)).toEqual({ ...toAngelPlaceOrder(base), ordertag: "twai7" });
  });

  it("POSTs cancelOrder", async () => {
    fetchMock.mockResolvedValueOnce(ok({ orderid: "9", uniqueorderid: "u" }));
    await new AngelAdapter().cancelOrder(session, "9");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toMatch(/\/order\/v1\/cancelOrder$/);
    expect(JSON.parse(init.body)).toEqual({ variety: "NORMAL", orderid: "9" });
  });

  it("GETs getOrderBook and getPosition", async () => {
    fetchMock.mockResolvedValueOnce(ok([{ orderid: "1", orderstatus: "open", quantity: "2" }])).mockResolvedValueOnce(ok(null));
    const a = new AngelAdapter();
    expect((await a.orderBook(session))[0]).toMatchObject({ orderId: "1", cancellable: true, quantity: 2 });
    expect(await a.positions(session)).toEqual([]);
    expect(fetchMock.mock.calls[0]![0]).toMatch(/\/order\/v1\/getOrderBook$/);
    expect(fetchMock.mock.calls[0]![1].method).toBe("GET");
    expect(fetchMock.mock.calls[1]![0]).toMatch(/\/order\/v1\/getPosition$/);
  });

  it("surfaces a broker rejection as a BrokerError", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ status: false, message: "Invalid Order Variety", errorcode: "AB1008", data: null }), { status: 200 }));
    await expect(new AngelAdapter().placeOrder(session, base)).rejects.toMatchObject({ code: "AB1008", message: "Invalid Order Variety" });
  });

  it("refuses when ANGEL_API_KEY is missing", async () => {
    delete process.env.ANGEL_API_KEY;
    await expect(new AngelAdapter().placeOrder(session, base)).rejects.toMatchObject({ code: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
