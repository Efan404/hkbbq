import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Printer,
  User,
  UtensilsCrossed,
} from "lucide-react";

/**
 * HK BBQ POS (Vite + React, Pure Frontend)
 *
 * Requirements implemented:
 * - UI/UX: follow hkbbq_v1.5.html layout/classes as closely as possible
 * - Language: keep Traditional Chinese wording (香港用語)
 * - Pricing rules: same as v1.5
 * - Max selection: 4 items, with the same alert message as v1.5
 * - Persistence: orderId & dailyTotal persisted to localStorage (v1.6 behavior)
 * - Printing: WebSocket payload/protocol from v1.6, send to ws://127.0.0.1:40213/
 *
 * Notes:
 * - This stays "pure frontend": WebSocket connects to a local service (RawBT Server).
 */

type PrintStatus = "idle" | "printing" | "success" | "error";

type Meat = {
  id: string;
  name: string;
  icon: string;
};

const WS_URL = "ws://127.0.0.1:40213/";

const LS_ORDER_ID = "hkbbq_orderId";
const LS_DAILY_TOTAL = "hkbbq_dailyTotal";

// RawBT / template constants (as in v1.6)
const FONT_TRUETYPE = 4;
const ALIGN_LEFT = "left";
const ALIGN_CENTER = "center";
const ALIGN_RIGHT = "right";

function safeParseInt(raw: string | null, fallback: number) {
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

function safeParseFloat(raw: string | null, fallback: number) {
  if (!raw) return fallback;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

export default function App() {
  // Menu config (香港繁體) — v1.5 is the source of truth
  const MEATS: Meat[] = useMemo(
    () => [
      { id: "duck", name: "燒鴨", icon: "🦆" },
      { id: "chicken_soy", name: "豉油燒雞", icon: "🐔" },
      { id: "chicken_white", name: "白切雞", icon: "🍗" },
      { id: "pork_roast", name: "燒肉", icon: "🥓" },
      { id: "pork_bbq", name: "蜜汁叉燒", icon: "🍖" },
    ],
    [],
  );

  // State (persisted: orderId, dailyTotal) — v1.6 behavior
  const [selectedMeats, setSelectedMeats] = useState<Meat[]>([]);
  const [isStudent, setIsStudent] = useState<boolean>(true); // v1.5: default ON
  const [orderId, setOrderId] = useState<number>(() =>
    safeParseInt(localStorage.getItem(LS_ORDER_ID), 1),
  );
  const [dailyTotal, setDailyTotal] = useState<number>(() =>
    safeParseFloat(localStorage.getItem(LS_DAILY_TOTAL), 0),
  );

  const [printStatus, setPrintStatus] = useState<PrintStatus>("idle");
  const [statusMessage, setStatusMessage] = useState<string>("");

  useEffect(() => {
    try {
      localStorage.setItem(LS_ORDER_ID, orderId.toString());
    } catch {
      // ignore
    }
  }, [orderId]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_DAILY_TOTAL, dailyTotal.toString());
    } catch {
      // ignore
    }
  }, [dailyTotal]);

  // Pricing — v1.5 rules
  const { totalPrice, comboName, basePrice, discountAmount } = useMemo(() => {
    const count = selectedMeats.length;
    let price = 0;
    let name = "請選擇燒味";
    let discount = 0;

    if (count === 1) {
      price = 28;
      name = "單拼飯";
      discount = 2;
    } else if (count === 2) {
      price = 30;
      name = "雙拼飯";
      discount = 2;
    } else if (count === 3) {
      price = 38;
      name = "三拼飯";
      discount = 3;
    } else if (count === 4) {
      price = 45;
      name = "四拼飯";
      discount = 5;
    }

    const finalPrice = count > 0 && isStudent ? price - discount : price;

    return {
      totalPrice: finalPrice,
      comboName: name,
      basePrice: price,
      discountAmount: discount,
    };
  }, [selectedMeats, isStudent]);

  // UI helper (v1.5)
  const toggleMeat = (meat: Meat) => {
    if (selectedMeats.find((m) => m.id === meat.id)) {
      setSelectedMeats(selectedMeats.filter((m) => m.id !== meat.id));
    } else {
      if (selectedMeats.length >= 4) {
        alert("老闆話最多只能四拼哦！");
        return;
      }
      setSelectedMeats([...selectedMeats, meat]);
    }
  };

  // Clear all persisted data (v1.6 feature / v1.6 wording, but keep Traditional)
  const handleClearData = () => {
    const ok = window.confirm(
      "⚠️ 警告：確定要清空所有數據嗎？\n\n這將重置：\n1. 當前單號 -> #1\n2. 今日營收 -> $0\n\n此操作不可恢復！",
    );
    if (!ok) return;

    setOrderId(1);
    setDailyTotal(0);
    try {
      localStorage.removeItem(LS_ORDER_ID);
      localStorage.removeItem(LS_DAILY_TOTAL);
    } catch {
      // ignore
    }
    alert("數據已重置");
  };

  // v1.6 WebSocket print protocol (payload + responseType)
  const handlePrintRequest = () => {
    if (selectedMeats.length === 0) return;

    setPrintStatus("printing");
    setStatusMessage("");

    // Android 平板需在 Server for RawBT 中開啟服務監聽
    const ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      const printCommands: Array<
        | {
            command: "print";
            text: string;
            attributesString: {
              printerFont: number;
              truetypeFontSize: number;
              alignment:
                | typeof ALIGN_LEFT
                | typeof ALIGN_CENTER
                | typeof ALIGN_RIGHT;
              bold: boolean;
            };
          }
        | { command: "cut" }
      > = [];

      const addText = (
        text: string,
        size = 22,
        align:
          | typeof ALIGN_LEFT
          | typeof ALIGN_CENTER
          | typeof ALIGN_RIGHT = ALIGN_LEFT,
        bold = false,
      ) => {
        printCommands.push({
          command: "print",
          text,
          attributesString: {
            printerFont: FONT_TRUETYPE,
            truetypeFontSize: size,
            alignment: align,
            bold,
          },
        });
      };

      // 1) 店舖名稱
      addText("燒味家族", 30, ALIGN_CENTER, true);
      addText("--------------------------------", 20, ALIGN_CENTER);

      // 2) 巨大單號（置中 + 大字）
      addText(`#${String(orderId).padStart(3, "0")}`, 60, ALIGN_CENTER, true);

      // 3) 時間
      const timeStr = new Date().toLocaleString("zh-HK", { hour12: false });
      addText(`時間: ${timeStr}`, 20, ALIGN_LEFT);
      addText("--------------------------------", 20, ALIGN_CENTER);

      // 4) 菜品詳情（包含具體菜品）
      addText(`${comboName}`, 32, ALIGN_LEFT, true);
      selectedMeats.forEach((meat, idx) => {
        addText(`  ${idx + 1}. ${meat.name}`, 28, ALIGN_LEFT);
      });

      // 5) 金額部分
      addText("--------------------------------", 20, ALIGN_CENTER);
      if (isStudent) {
        addText(`原價: HK$${basePrice}`, 22, ALIGN_RIGHT);
        addText(`學生優惠: -HK$${discountAmount}`, 22, ALIGN_RIGHT);
      }
      addText(`總計: HK$${totalPrice}`, 40, ALIGN_RIGHT, true);

      // 6) 底部
      addText("\n多謝惠顧，歡迎再次光臨", 22, ALIGN_CENTER);
      addText("\n\n", 20, ALIGN_LEFT);

      // 7) 切刀
      printCommands.push({ command: "cut" });

      const payload = {
        printer: "current",
        copies: 1,
        template: "default",
        commands: printCommands,
      };

      ws.send(JSON.stringify(payload));
    };

    ws.onmessage = (event) => {
      try {
        const response = JSON.parse(String(event.data)) as {
          responseType?: "success" | "error";
          errorMessage?: string;
        };

        if (response.responseType === "success") {
          // success flow aligned to v1.6: only success counts to daily total
          setPrintStatus("success");
          setDailyTotal((prev) => prev + totalPrice);

          window.setTimeout(() => {
            setOrderId((prev) => prev + 1);
            setSelectedMeats([]);
            setPrintStatus("idle");
          }, 1500);

          ws.close();
        } else if (response.responseType === "error") {
          setPrintStatus("error");
          setStatusMessage(response.errorMessage || "打印機返回錯誤");
          ws.close();
        } else {
          // Unknown message; keep waiting, but you can surface it for debugging if needed
        }
      } catch (e) {
        // If the service sends non-JSON, treat as error for visibility
        setPrintStatus("error");
        setStatusMessage("回包解析失敗，請檢查打印服務");
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };

    ws.onerror = () => {
      setPrintStatus("error");
      setStatusMessage("無法連接打印服務 (ws://127.0.0.1:40213/)");
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  };

  const closeError = () => {
    setPrintStatus("idle");
    setStatusMessage("");
  };

  // For v1.5 UI: selected indicator uses presence
  const isSelected = (meat: Meat) =>
    selectedMeats.some((m) => m.id === meat.id);

  return (
    <div className="min-h-screen bg-orange-50 p-4 md:p-6 font-sans relative">
      {/* 頂部通欄 */}
      <div className="max-w-7xl mx-auto mb-6">
        <div className="bg-orange-600 text-white p-4 rounded-xl shadow-md flex items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-3">
              <UtensilsCrossed className="w-8 h-8" /> 燒味家族
            </h1>
            <div className="text-xs text-orange-100 mt-1 opacity-90">
              今日營收：HK${dailyTotal}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClearData}
              className="hidden sm:inline-flex bg-white/10 px-3 py-2 rounded-lg text-center backdrop-blur-sm border border-white/20 hover:bg-white/15 transition-colors text-sm font-medium"
              title="清空單號與今日營收"
            >
              重置數據
            </button>

            <div className="bg-white/10 px-4 py-2 rounded-lg text-center backdrop-blur-sm border border-white/20">
              <div className="text-xs opacity-80 text-orange-100">當前單號</div>
              <div className="font-mono font-bold text-2xl">#{orderId}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 主佈局 */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* 左側：菜單區域 */}
        <div className="md:col-span-8">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-orange-100 h-full">
            <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
              <span className="w-1.5 h-6 bg-orange-500 rounded-full" />
              選擇燒味
              <span className="text-sm font-normal text-gray-500 ml-2">
                (已選 {selectedMeats.length}/4)
              </span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {MEATS.map((meat) => {
                const selected = isSelected(meat);
                return (
                  <button
                    key={meat.id}
                    onClick={() => toggleMeat(meat)}
                    className={`
                      relative p-6 rounded-xl border-2 text-left transition-all duration-200 group
                      ${
                        selected
                          ? "border-orange-500 bg-orange-50 shadow-md ring-1 ring-orange-200"
                          : "border-gray-100 bg-white hover:border-orange-200 hover:bg-orange-50/30"
                      }
                    `}
                    type="button"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-4xl">{meat.icon}</span>
                        <span
                          className={`text-xl font-bold ${
                            selected ? "text-orange-800" : "text-gray-700"
                          }`}
                        >
                          {meat.name}
                        </span>
                      </div>
                      {selected && (
                        <CheckCircle2 className="w-8 h-8 text-orange-600" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 右側：結算控制面板 */}
        <div className="md:col-span-4">
          <div className="bg-white rounded-2xl shadow-lg border border-orange-100 sticky top-6 flex flex-col">
            <div className="p-6 space-y-6">
              {/* 學生優惠開關 */}
              <div>
                <div
                  onClick={() => setIsStudent(!isStudent)}
                  className={`
                    flex items-center justify-between p-4 rounded-xl border-2 cursor-pointer transition-colors select-none
                    ${
                      isStudent
                        ? "border-blue-200 bg-blue-50"
                        : "border-gray-100 hover:border-gray-200"
                    }
                  `}
                  role="button"
                  tabIndex={0}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-full ${
                        isStudent
                          ? "bg-blue-500 text-white"
                          : "bg-gray-200 text-gray-500"
                      }`}
                    >
                      <User size={20} />
                    </div>

                    <div>
                      <div className="font-bold text-gray-800">學生優惠</div>
                      <div className="text-xs text-blue-600 font-medium">
                        {selectedMeats.length === 4
                          ? "四拼立減 $5"
                          : selectedMeats.length === 3
                            ? "三拼立減 $3"
                            : "雙拼立減 $2"}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 ${
                      isStudent ? "bg-blue-500" : "bg-gray-300"
                    }`}
                  >
                    <div
                      className={`w-5 h-5 bg-white rounded-full shadow-sm transform transition-transform duration-200 ${
                        isStudent ? "translate-x-5" : ""
                      }`}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-gray-100" />

              {/* 金額明細 */}
              <div>
                <div className="flex justify-between items-center mb-2 text-gray-500 text-sm">
                  <span>套餐類型</span>
                  <span>{comboName}</span>
                </div>

                {/* 動態顯示原價 */}
                {selectedMeats.length > 0 && (
                  <div className="flex justify-between items-center mb-2 text-gray-400 text-sm">
                    <span>原價</span>
                    <span className="line-through">HK${basePrice}</span>
                  </div>
                )}

                {isStudent && selectedMeats.length > 0 && (
                  <div className="flex justify-between items-center mb-2 text-blue-600 text-sm font-medium">
                    <span>學生折扣</span>
                    <span>-HK${discountAmount}</span>
                  </div>
                )}

                <div className="flex justify-between items-end mt-4 mb-6">
                  <span className="text-gray-600 font-medium">應收金額</span>
                  <span className="text-4xl font-bold text-gray-900">
                    <span className="text-2xl mr-1">HK$</span>
                    {totalPrice}
                  </span>
                </div>

                {/* 打印按鈕 */}
                <button
                  onClick={handlePrintRequest}
                  disabled={
                    selectedMeats.length === 0 || printStatus === "printing"
                  }
                  className={`
                    w-full py-5 rounded-xl font-bold text-xl flex items-center justify-center gap-3 shadow-lg transition-all
                    ${
                      selectedMeats.length === 0 || printStatus === "printing"
                        ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                        : "bg-orange-600 text-white hover:bg-orange-700 hover:shadow-orange-200 hover:-translate-y-0.5 active:translate-y-0"
                    }
                  `}
                  type="button"
                >
                  <Printer size={28} />
                  確認出票
                </button>

                <div className="mt-3 text-xs text-gray-400">
                  打印服務：<span className="font-mono">{WS_URL}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 打印狀態模態框（v1.5 風格） */}
      {printStatus !== "idle" && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 animate-in fade-in zoom-in duration-200">
            {printStatus === "printing" && (
              <div className="text-center space-y-4 py-4">
                <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto">
                  <Printer size={32} className="animate-pulse" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900">正在打印</h3>
                  <p className="text-gray-500 mt-1">已發送指令，請稍候…</p>
                </div>
                <div className="text-xs text-gray-400">
                  如長時間無反應，請檢查 RawBT Server 是否已啟動。
                </div>
              </div>
            )}

            {printStatus === "success" && (
              <div className="text-center space-y-4 py-4">
                <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 size={48} />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-gray-900">出票完成</h3>
                  <p className="text-gray-500 mt-1">正在準備下一單...</p>
                </div>
              </div>
            )}

            {printStatus === "error" && (
              <div className="text-center space-y-4">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle size={32} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900">打印失敗</h3>
                  <p className="text-red-600 font-medium mt-1">
                    {statusMessage || "請檢查打印機連接"}
                  </p>
                </div>
                <button
                  onClick={closeError}
                  className="w-full py-3 mt-4 rounded-xl bg-gray-900 text-white font-bold hover:bg-gray-800"
                  type="button"
                >
                  關閉並重試
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
