# 高鐵台中站（THSR Taichung Station）建築參考簡報 — Blender 建模用

> 整理日期：2026-12-02。資料來源：台灣高鐵官網樓層導覽（等角平面圖 SVG）、Wikimedia Commons 實景照片（2006–2024 年，逐張實際檢視）、中/英/日維基百科、OpenStreetMap、Esri World Imagery 衛星影像。
>
> **標記說明**
> - **（觀察）**＝直接從照片或官方平面圖看到。
> - **（估計）**＝由照片比例、衛星影像量測或常理推算，誤差約 ±10–20%。
> - **（未驗證）**＝僅單一文字來源或無法由照片確認。
>
> **建議座標慣例**：Y 軸＝軌道方向（北為 +Y），X 軸＝東為 +X，Z 向上。實際軌道軸線約為北偏東 5°（NNE–SSW）（估計，衛星影像），建模時可先當作正南北向。
>
> **方位速記**：東側＝2F 高架臨停車道＋出口 1A/1B/2＋P1 立體停車場；西側＝2F 車站廣場＋出口 4A/4B；南端西南角＝出口 3 → 臺鐵新烏日站／捷運；1F＝北段出口 7（計程車、接送）、中南段出口 5/6（客運轉運站）。

---

## 1. Exterior massing（外觀量體）

### 1.1 整體形狀與尺寸
- 站體為**沿軌道方向的長條形高架車站**，設計概念為「梭子」（梭形）（未驗證，中文維基；設計者 HOY Architects／華業建築師事務所，另有報導稱翁祖模建築師，來源互相矛盾）。
- 文字來源尺寸：**站體長 420 m、寬 50 m、高 30 m**（未驗證，僅中文維基）。總樓地板面積 51,973 m²（日文維基）或約 11 萬 m²（網路貼文）— 數字互相矛盾，請勿當作精確值。
- 衛星影像量測（估計）：
  - **大屋頂長約 340 m**（±15 m）。
  - 屋頂平面為**兩端收窄、中段鼓出的梭形**：兩端寬約 50 m，中段最寬約 70–78 m。
  - 屋頂沿長向分為**東、西兩片**有金屬包覆的屋面，中間留一條**寬約 12–15 m 的縱向帶**，只有白色空間桁架、無屋面板（位於兩股通過線正上方，可見天空）（觀察：衛星影像＋月台照片）。
- 站體南端外緊接一座**淺藍綠色鋼桁架橋**（下承式桁架，跨越臺鐵與道路）（觀察）；北端外為 6 股道逐漸收束的混凝土高架橋。

### 1.2 屋頂
- 斷面：**近乎水平、微微上拱的淺弧形**，側面看是一條很薄的屋簷線，兩端屋簷略為下斜（觀察）。屋簷外挑超出立面約 8–10 m（估計）。
- 屋面材質：**銀灰色金屬浪板／直立鎖縫板**（觀察）；底面可見桁條與淺灰米色金屬底板，無天花。
- 結構：**白色／淺灰色圓鋼管空間桁架**（三角斷面桁架＋空間網架）（觀察）。
- 支撐：屋頂由一組組**斜向圓鋼管撐桿（V／Y 形）**支撐，撐桿下端落在月台層外側混凝土護牆上的**楔形混凝土托座**；沿長向每約 20–25 m 一組（估計，全長約 14–16 組）。
- 天窗：沒有獨立天窗；採光來自中央無屋面板的桁架帶、屋簷下開放的月台層側面，以及月台上方的半透明採光帶（觀察）。
- 月台中線上方有**深藍色縱向鋼箱梁／天溝梁**，下掛燈具、車廂編號牌、監視器（觀察）。

### 1.3 立面（由下而上）
1. **1F**：大部分為開放式架空層（客運轉運站、車道、停車場），方形與圓形清水混凝土柱；高鐵高架橋墩為**直徑約 2.5 m 的圓柱＋外擴帽梁**（觀察；尺寸為估計）。
2. **2F 大廳層**：**淺綠色（藍綠調）玻璃帷幕牆**，深灰／銀灰鋁框；分割約為寬 1.5 m × 高 1.2 m 的橫向格（估計）。入口兩側為**灰色花崗石包覆的梯形（上窄下寬）實牆墩**（觀察）。
3. **月台層外緣**：一道連續的**淺灰／米白色預鑄混凝土護牆帶**，高約 4–5 m（估計），上有一條水平凹槽線；每組撐桿處有突出的托座（觀察）。
4. **護牆以上**：開放的月台層（可見列車、桁架）＋外挑屋簷。
- 入口雨庇：**白色鋼梁＋玻璃／鋁格柵的平頂雨庇**，由灰色花崗石柱墩斜撐懸挑，外挑約 6–8 m（估計）。入口 1A、4B 上方掛有**圓形白面指針時鐘**（直徑約 1 m）（觀察）。
- 入口門楣標示：深灰色橫帶，白字「高鐵台中站 HSR Taichung station」＋「4A 入口 Entrance」（觀察）。

### 1.4 高鐵軌道與建築的關係
- 高鐵高架橋**直接穿過建築頂層**：3F 月台層即橋面，6 股道＋2 座島式月台都在大屋頂下；2F 大廳在橋面正下方；1F 在最底層（觀察／官方平面圖）。

### 1.5 出入口（官方平面圖，觀察）
| 編號 | 樓層 | 位置 | 通往 |
|---|---|---|---|
| 1A | 2F | 東側、偏北（中央大廳東面） | 臨停下客區、無障礙接送、P1 停車場、多功能會議室 |
| 1B | 2F | 東側、中段 | 臨停下客區、P1 停車場 |
| 2 | 2F | 東側、南端 | 臨停下客區、P1 停車場 |
| 3 | 2F | 西南角 | 臺鐵通廊 → 新烏日站、捷運高鐵臺中站、烏日客運南站；車站廣場 |
| 4A | 2F | 西側、偏北 | 車站廣場（2F 平台，有大階梯下到地面） |
| 4B | 2F | 西側、中段 | 車站廣場 |
| 5 | 1F | 客運轉運站東側 | 客運月台、P1 |
| 6 | 1F | 客運轉運站西側 | 客運／公車月台、高鐵快捷公車 |
| 7 | 1F | 北段（平面圖上有 3 個方向的門） | 計程車乘車區、一樓臨停接送區、P2–P4、機車／腳踏車停車場 |
- 維基稱「共 9 個出口」，但列表與官方圖都是 1A、1B、2、3、4A、4B、5、6、7（出口 7 有多個門）。
- 每個 2F 入口為 3–4 樘**玻璃自動門**，深灰門框（觀察）。

### 1.6 車道、計程車、停車、客運位置
- **2F 東側高架臨停車道**（kiss-and-ride）：與 2F 大廳同高，貼著東立面，2–3 車道，由匝道連接；人行道鋪淺灰方磚＋黃色路緣線（觀察）。
- **P1 立體停車場**：在車站東南側，平面呈 L／三角形，東北角有螺旋車道；以**兩座 2F 人行天橋**連接車站東側（衛星影像觀察）。天橋為**成對外傾桅杆的斜張橋**造型，白／淺灰色（觀察）。
- **P2（載客專用平面停車場，約 55 格）**、P3、P4：1F 北段出口 7 旁（官方資料）。
- **計程車**：1F 出口 7 乘車；排班車沿西側站區二路、在 2F 平台下方排隊（觀察：照片＋衛星影像；確切上車車道未驗證）。
- **客運轉運站**：1F，站體正下方中南段，夾在出口 5（東）與出口 6（西）之間（官方平面圖）。
- **2F 西側車站廣場**：2F 高度的戶外平台（中央有方形挖空天井），以大階梯（混凝土＋不鏽鋼扶手，中間有平台）下到地面；平台邊為綠色玻璃欄杆＋植栽槽（觀察）。

### 1.7 與臺鐵新烏日站、捷運高鐵臺中站的關係
- 臺鐵台中線在高鐵站**南端下方東西向穿過**；**新烏日站**（跨站式站房，2F 穿堂、地面 2 座島式月台）位於高鐵站**西南方**、高鐵高架橋西側（OSM、衛星影像觀察）。
- **捷運綠線高鐵臺中站**（G17，**平面車站**、2 座側式月台）緊貼新烏日站**北側**、高鐵高架橋西側；捷運軌道由東向西從高鐵高架橋下穿過後進站（觀察）。
- 連接方式：高鐵 **2F 出口 3 → 2F 封閉式通廊（有電動步道）→ 新烏日站 2F 大廳 → 大廳內的捷運入口**，全程室內、同為 2F 高度（觀察＋官方說明）。

---

## 2. Level stacking（樓層配置）

| 樓層 | 內容 | 樓板高程（估計） |
|---|---|---|
| 屋頂 | 鋼桁架大屋頂 | 頂部約 +28～30 m（總高 30 m 為未驗證） |
| **3F 月台層** | 2 座島式月台、6 股道（含中央 2 股通過線） | 月台面約 +15～16 m |
| **2F 大廳層** | 車站大廳（非付費區）、售票處、自動售票機、2 個付費候車區、驗票閘門、商店餐飲、廁所、哺乳室、出口 1A/1B/2/3/4A/4B、臺鐵通廊 | 約 +7～8 m |
| **1F 地面層** | 客運轉運站（出口 5/6）、出口 7 門廳、計程車、臨停接送、P2–P4、租車櫃台、寄物櫃 | 0 m |

- 沒有找到官方樓層高度；以上依照片估算：1F 淨高約 5–6 m（汽車高度比例）、2F 大廳天花淨高約 7–8 m（人身高比例）。全部為**估計**。
- **月台與股道**（中／日／英維基一致，已驗證）：**2 座島式月台、6 股道**。由東到西：

| 股道 | 月台面 | 方向 | 位置 |
|---|---|---|---|
| 1 | 1A | 南下（往左營） | 第 1 月台外側（東緣） |
| 2 | 1B | 南下 | 第 1 月台內側 |
| 3 | 無 | 南下通過線 | 中央 |
| 4 | 無 | 北上通過線 | 中央 |
| 5 | 2A | 北上（往南港） | 第 2 月台內側 |
| 6 | 2B | 北上 | 第 2 月台外側（西緣） |

  - 第 1 月台（南下）在**東**、第 2 月台（北上）在**西**（官方 3F 圖＋指北針，觀察）。
  - 1A 在外側、1B 在內側為照片觀察；2A 內側、2B 外側為依編號順序推定（未驗證）。
- 車廂位置：**12 車在北端、1 車在南端**（官方 3F 圖）。
- 月台長度：未找到官方數字。列車 12 節約 304 m，月台應約 310–320 m（未驗證）。月台寬約 10–12 m（估計）。
- **月台門／安全柵欄：沒有**。至 2024 年照片只有黃色警示帶與白色月台邊線（觀察）。
- 月台雨庇即大屋頂本身（白色鋼桁架＋銀灰金屬屋面＋深藍色縱梁），無獨立雨庇。

---

## 3. Concourse interior — unpaid（2F 大廳非付費區）

### 3.1 平面配置（官方 2F 圖，北在左）
- 2F 為一個長矩形大空間，由北到南依序為：**北付費候車區 →（閘門）→ 中央車站大廳 →（閘門）→ 南付費候車區 →（閘門）→ 南端大廳（出口 2、3、美食區）**。
- 東西兩側沿外牆各有一條通道，可繞過付費區連通全長；外牆側排列商店、廁所。
- 中央大廳：東為出口 1A/1B、西為出口 4A/4B，東西貫通。

### 3.2 天花
- **淺灰白色金屬平板天花**，做成大塊矩形「浮板」，板塊之間與周邊是凹入的**鋁格柵（長條百葉）帶**；嵌入式筒燈點狀排列（觀察）。
- 靠外牆與挑高區可見上層結構的斜面與深色凹槽。
- 淨高約 7–8 m（估計）；商店上方局部降板約 3.5–4 m（估計）。
- 無天窗；自然光來自東西立面玻璃帷幕與上部高側窗（藍綠色玻璃格窗）（觀察）。

### 3.3 柱
- **大型矩形柱墩**，斷面約 1.5–2 m 見方（估計），包覆**深灰色燒面花崗石**；部分柱下段或側面包**髮絲紋不鏽鋼板**，柱面掛燈箱廣告（觀察）。
- 柱距：橫向約 12 m、縱向約 20–25 m（估計，對應屋頂撐桿節距）。

### 3.4 地坪
- **暖淺灰色花崗石地磚**，約 60 × 60 cm（估計），局部有**深灰色帶狀鋪面**（寬約 1–2 m 的導引帶）；有淺色導盲磚路徑（觀察）。

### 3.5 售票處
- 官方圖標示 2 處：
  1. **中央大廳的獨立島式售票櫃台**：一長排約 8–10 個窗口；下部為**淺灰色沖孔金屬板**檯身，**黑色石材檯面**，上部玻璃隔屏＋不鏽鋼立柱，每窗上方有**藍底白字背光橫牌**；前方有不鏽鋼紅龍柱排隊線，地面貼橘色等候線（觀察）。
  2. **東牆側（1A–1B 之間）的嵌牆式售票處**：深灰石材牆面內凹櫃台，上方有外挑深色雨庇狀燈檐，標示「售票 Tickets」（觀察）。
- 售票亭後方可見**深色方盒狀機械塔＋翼狀玻璃頂棚**的島式小亭（觀察）。

### 3.6 自動售票機
- **白／淺灰色落地式機台**，高約 1.7 m，5 台一排（觀察）；背後為灰色金屬板矮牆＋不鏽鋼圓管框，上方深灰橫牌「自動售票機（信用卡／金融卡）」白字＋橘色底線。
- 官方圖標示 4 處：中央大廳 2–3 處、南端大廳 1 處（觀察）。

### 3.7 旅客服務台
- 中央大廳、中央售票島旁。**弧形白色櫃台**，局部**橘色背光面板**，旁立銀灰色資訊柱，頂端橘色圓形「?」標誌（觀察）。

### 3.8 發車資訊大看板
- 位置：中央大廳上方，自天花**懸吊**，橫跨通往閘門的動線，面向入口（觀察）。
- 尺寸：寬約 8–9 m、高約 1.5 m（估計）。
- 外觀：**黑底**；左半「南下 Southbound」、右半「北上 Northbound」，**中央為圓形指針時鐘**。
  - 舊版（至約 2020 年）：橘／紅／綠色 LED 點矩陣。
  - 新版（2021 年起）：全彩顯示，上緣橘色標題條，車次白字、站名綠（南下）／藍（北上）（觀察）。
- 看板上方另掛一塊深灰色出口指標牌（出口 5-6 客運轉運站、出口 3 捷運／台鐵）。
- 柱上另有紅色 LED 數字時鐘、小型液晶時刻螢幕（觀察）。

### 3.9 商店配置
- 沿東、西外牆與付費區外圍成帶狀排列；南端東側有一整區大型餐飲區（官方 2F 圖上最大的「飲食」區塊）。
- 大廳中央有數個**獨立島式商店亭**：深灰框＋玻璃，頂部有翼狀玻璃頂棚（觀察）。
- 官方 2F 商店名單（會隨時間變動）：7-ELEVEN、全家、星巴克、摩斯漢堡、麥當勞、樂雅樂、一風堂、大戶屋、爭鮮、Sukiya、路易莎、台鐵便當、高鐵便當，以及多家伴手禮店（太陽堂、洪瑞珍、裕珍馨、舊振南、玉珍齋等）。
- 其他設施（官方圖）：警察服務台（1B 附近）、旅遊服務中心、穆斯林祈禱室（西側北段）、保健室（東側、南付費區旁）、多功能會議室（東側北段）、自行車組裝區（南段）、ATM 3 處。

### 3.10 指標系統（已驗證）
- **深炭灰／深藍灰底、白字**，中英雙語；**出口編號用黃色**；牌面下緣或局部有**橘色色條**（觀察）。
- 型式：天花吊掛橫牌、垂直吊掛的窄長牌（如「出口 Exit ↑」）、落地資訊柱（深藍灰色，頂部藍底白「?」）（觀察）。
- 緊急出口燈為綠色（觀察）。

### 3.11 照明
- 天花嵌入式筒燈為主（暖白～中性白），格柵帶內藏線性燈；商店與燈箱提供大量側向光。夜間整體偏暗、對比強（觀察）。

---

## 4. Ticket gates（驗票閘門）

- **共 3 組閘門陣列**（官方 2F 圖有 3 個「驗票閘門」標記，觀察）：
  1. **北付費區南緣** — 面向中央大廳。
  2. **南付費區北緣** — 面向中央大廳（與 1 隔著中央大廳相對）。
  3. **南付費區南緣** — 面向南端大廳（靠出口 2、3、臺鐵通廊）。
- 每組約 **8–12 個通道**（估計；照片中可數到約 9–10 個），一端有**玻璃＋不鏽鋼的站務員亭**（約 2 × 2 m，上方有液晶螢幕），旁為無障礙寬通道（觀察）。
- 閘門外觀（觀察）：
  - **髮絲紋不鏽鋼機箱**，頂面斜切；深灰色感應／螢幕面板。
  - **紅色扇形擋板**（左右各一片）。
  - 機箱端面貼**黃底黑圖示**面板，遠看整排是一列黃色方塊。
  - 尺寸（估計）：長約 1.9 m、高約 1.0–1.1 m、機箱寬約 0.3 m、通道淨寬約 0.6 m。
- 閘門上方吊掛深灰色指標牌（例：「← 1-6 車廂｜7-12 車廂 →」）。

---

## 5. Paid-area waiting area（付費區候車區）

- **有南、北兩個付費候車區**，各為約 60–70 m × 35–40 m 的矩形（估計，依官方圖比例），位於月台正下方。
- **座椅**：**4–5 人一組的連排椅**，黑／深灰色椅面椅背（沖孔金屬或 PU），鍍鉻鋼腳與扶手，背靠背成排；博愛座椅背貼白底標示（觀察）。非付費區的大廳周邊也有同款座椅。
- **付費區內設施**（官方圖）：飲食店、商店（販賣亭）、飲水機、公共電話、上網／充電區、廁所（北付費區在東北角；南付費區在東緣中段）、AED。**哺乳室**在北付費區東南角旁；**寄物櫃**在南付費區西緣北段外側、西側廁所旁（另 1F 客運轉運站也有）。
- **通往月台的垂直動線**（官方 2F＋3F 圖，觀察）：
  - 每個付費區：**東緣 2 座電扶梯／樓梯＋1 部電梯 → 第 1 月台（南下）**；**西緣 2 座電扶梯／樓梯＋1 部電梯 → 第 2 月台（北上）**。
  - 同一側的 2 座電扶梯**背對背、朝相反方向上升**（一座往北升、一座往南升），電梯在兩者之間。
  - 合計每月台 **4 座電扶梯（梯）＋2 部電梯**；全站 8＋4。
- **電扶梯／樓梯外觀**：一道**寬樓梯（深灰石階、黃色止滑條）與 1 座電扶梯並排**，玻璃欄板＋不鏽鋼扶手；梯下側面以深灰石板或不鏽鋼板包封（觀察一處；其餘各處是否同型未驗證）。
- **電梯**：**玻璃井道＋不鏽鋼框**的透明電梯（觀察）。
- 2F 非付費區另有往 1F 的電扶梯與電梯，都在東側：出口 1A 附近一組（對應 1F 出口 7 門廳）、出口 1B 附近一組（對應 1F 客運轉運站）（官方圖觀察；上下對應關係為推定）。

---

## 6. Platforms（3F 月台層）

- **地坪**：**淺灰／米白色方形止滑地磚**，約 30 × 30 cm（估計），夾雜深灰磚形成格狀；地面有**橘色排隊線與箭頭**（觀察）。
- **月台邊緣**：由外而內為白色月台邊石（寬約 0.5–0.6 m）→ **黃色警示導盲磚帶**（寬約 0.3–0.4 m）→ 一般地磚（觀察）。
- **安全柵欄**：無（觀察，至 2024 年）。
- **月台與通過線之間的隔牆**：內側股道（1B／2A）與通過線之間有一道連續隔牆 — 下部灰色板牆（約 1.2 m），上部為**斜置的綠色玻璃窗帶**，再上方有混凝土橫梁帶（觀察）。
- **外側（1A／2B 外緣）**：軌道外為深灰色矮護牆（約 1.2–1.5 m），外面直接是開放視野（觀察）。
- **屋頂支撐**：月台面上幾乎沒有柱子；斜撐桿落在軌道外側護牆與中央隔牆線上（觀察）。
- **月台上的量體**：
  - **灰色小口磚包覆的機電／設備核心**（約 3 × 3 m、高到桁架下緣），有不鏽鋼雙開門（觀察）。
  - **樓梯／電扶梯出口**：玻璃圍欄＋不鏽鋼框的圍護，門楣為深灰牌＋**黃底黑字「出口 Exit」**（觀察）。
  - **電梯**：玻璃井道（觀察）。
- **垂直動線位置**（官方 3F 圖）：每月台 2 群，各為「電扶梯–電梯–電扶梯」；**北群約在 9–11 車、南群約在 3–5 車**（估計，依圖比例；即離月台兩端各約 1/4 處）。月台中段有 AED 與公共電話。
- **指標**：
  - **深藍灰色落地月台柱**（高約 3.5 m，成對），頂部「1B／1A」、「南下 S.bound」、路線圖（觀察）。
  - 懸吊式**黑底 LED／LCD 列車資訊顯示器**，橘紅色外框（觀察）。
  - 屋頂藍色縱梁下掛**車廂編號牌**（白底數字＋橘色「自由座」）（觀察）。
  - 白底黑字站名牌「台中 Taichung」貼於隔牆（觀察）。
- **座椅與候車設施**：黑色連排椅靠設備核心放置；不鏽鋼圓筒垃圾桶成對（觀察）。沒看到獨立的密閉候車室（未驗證）。
- **月台兩端**：屋頂範圍外為露天段，淺灰混凝土鋪面、欄杆、藍灰色路燈桿、灰磚機房小屋（觀察）。
- 架空線：白色鋼管電桿立於軌道間或附掛於屋頂桁架（觀察）。

---

## 7. Transfer links（轉乘連結）

### 7.1 往臺鐵新烏日站的通廊
- 起點：**2F 西南角出口 3**（玻璃自動門＋深色落地指標柱「3 入口 高鐵台中站」）。
- 高度：**2F，全程室內**。
- 長度：約 150–200 m（估計，衛星影像）。
- 外觀（觀察）：
  - 封閉式通廊，兩側玻璃帷幕（上部橫向格窗）。
  - **白色斜撐／樹枝狀鋼柱**沿側邊排列。
  - 中央設 **2 道並排的電動步道**（不鏽鋼側板、黑色扶手帶），旁為一般走道＋導盲磚。
  - 天花為淺灰金屬板＋筒燈。
- 與新烏日站大廳交接處有一段**約 8 階的寬階梯**（2007 年照片；現況未驗證）。
- 新烏日站 2F 大廳為商場型空間，屋頂為白色大跨弧形屋面（衛星影像觀察）。

### 7.2 往捷運綠線高鐵臺中站
- 經同一條通廊進入新烏日站 2F 大廳，**捷運入口在大廳內**：白色牆面上做成**綠白色捷運列車車頭造型的門洞**，上方為波浪狀木色格柵天花＋線燈（觀察）。之後下到地面層月台。
- 捷運站體：**平面車站、2 座側式月台**；**銀色金屬波浪形屋頂**，側面為弧形玻璃帷幕＋白色格框；有 3 個出口（觀察／Commons 分類）。
- 位置：新烏日站北側、高鐵高架橋西側，距高鐵站南端約 100–150 m（估計）。
- 官方 2F 圖在出口 3 旁同時標示「捷運 MRT」與「臺鐵 TRA」。

### 7.3 客運轉運站（1F）
- 位置：站體正下方中南段，介於出口 5（東）與出口 6（西）之間；從 2F 以電扶梯／電梯下達。
- **室內候車大廳**（觀察）：淺灰地磚、白色長條格柵天花；客運業者櫃台（白底橘綠色帶）；黑色連排椅；吊牌「← 出口 5｜出口 6 →」。
- 出口 5、6：不鏽鋼框玻璃門，門楣深灰牌「高鐵台中站 6 入口」（觀察）。
- **月台區**（觀察）：在高架橋下的半戶外車道，清水混凝土柱、外露管線、工業吊燈；路緣貼**黃黑斜紋警示帶**；每個月台有一支**深色落地站牌柱，下半為白色背光路線圖燈箱**，頂部月台號。
- **月台編號**（官方轉乘資訊）：**第 1–5 月台**（公路客運／台灣好行）、**第 11–21 月台**（市區公車、高鐵快捷公車）。第 6–10 月台是否存在未驗證。照片中第 18、19 月台在出口 6 旁；其餘月台在東／西哪一側未驗證。
- 「烏日客運南站」為站外另一處（出口 3 附近）。

### 7.4 計程車、臨停接送、接駁
- **計程車乘車區**：1F 出口 7（北段）。
- **2F 臨停下客區**：東側出口 1A、1B、2 外的高架車道。
- **1F 臨停接送區＋P2 載客專用停車場**：出口 7 旁；2012 年起實施「接送車輛樓層分流」（下客在 2F、接客在 1F）。
- **P1 立體停車場**：東側，經 2F 天橋進站。
- **機車、腳踏車停車場**：1F 北段出口 7 西側；2F 東側出口外也有機車停車標示。
- **高鐵快捷公車**：1F 出口 6 方向。
- **租車櫃台**：1F 客運轉運站內。

---

## 8. Useful photo URLs（建議自行開啟的照片）

外觀
1. https://commons.wikimedia.org/wiki/File:Taiwan_HighSpeedRail_TaiChung_Station_4.JPG — 東側 2F 臨停車道：玻璃雨庇、花崗石柱墩、混凝土護牆帶、屋頂斜撐。
2. https://commons.wikimedia.org/wiki/File:Taiwan_HighSpeedRail_TaiChung_Station_5.JPG — 從 2F 平台斜看整個長向立面與屋簷。
3. https://commons.wikimedia.org/wiki/File:Taxis_Stand_by_at_THSR_Taichung_Station_20150801.jpg — 完整剖面關係：1F 架空層、2F 平台、護牆、屋頂撐桿。
4. https://commons.wikimedia.org/wiki/File:Entrance_4B,_THSR_Taichung_Station_20150801.jpg — 西側 4B 入口：雨庇、圓鐘、綠玻璃帷幕。
5. https://commons.wikimedia.org/wiki/File:Entrance_4A,_THSR_Taichung_Station_20180825.jpg — 4A 入口正面：門框、標示、梯形石墩。
6. https://commons.wikimedia.org/wiki/File:Taiwan_High_Speed_Rail_Taichung_Station_01.JPG — 2007 年東側遠景：聯外匝道與整體量體。
7. https://commons.wikimedia.org/wiki/File:Kiss_and_ride_Area_of_THSR_Taichung_Station.jpg — 2F 臨停車道與斜張人行天橋。
8. https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=120.6146,24.1096,120.6174,24.1140&bboxSR=4326&imageSR=3857&size=669,1150&format=jpg&f=image — 衛星俯視：梭形屋頂、中央桁架帶、P1 與天橋、新烏日站。

大廳／閘門／候車
9. https://commons.wikimedia.org/wiki/File:2021-08-08_train_information_display_at_the_concourse_of_THSR_Taichung_Station.jpg — 中央大廳新版發車大看板與指標。
10. https://commons.wikimedia.org/wiki/File:Concourse_of_HSR_Taichung_Station_20210217.jpg — 大廳全景：天花浮板、花崗石柱、地坪。
11. https://commons.wikimedia.org/wiki/File:20220717_高鐵臺中站車站大廳_03.jpg — 島式售票櫃台近景。
12. https://commons.wikimedia.org/wiki/File:20230603_Interior_of_Taichung_Station_(THSR)_01.jpg — 自動售票機。
13. https://commons.wikimedia.org/wiki/File:Ticket_barriers_at_the_Concourse_of_THSR_Taichung_Station.jpg — 閘門陣列與站務亭。
14. https://commons.wikimedia.org/wiki/File:Ticket_Barrier_in_THSR_Taichung_Station.jpg — 閘門近照（不鏽鋼機箱、紅色扇形擋板）。
15. https://commons.wikimedia.org/wiki/File:20230603_Interior_of_Taichung_Station_(THSR)_09.jpg — 付費區往月台的樓梯＋電扶梯。
16. https://commons.wikimedia.org/wiki/File:THSR_Taichung_Station_Lobby.jpg — 候車座椅、玻璃帷幕與白色鋼骨。
17. https://commons.wikimedia.org/wiki/File:In_THSR_Taichung_Station.jpg — 全景：電扶梯側面與玻璃電梯井。

月台
18. https://commons.wikimedia.org/wiki/File:Platform_1B_and_1A,_THSR_Taichung_Station_20230611.jpg — 第 1 月台軸線：月台柱、桁架、藍色縱梁、地坪。
19. https://commons.wikimedia.org/wiki/File:On_the_North-bound_Platform_of_THSR_Taichung_Station_in_Weekday_during_the_COVID-19_Pandemic_01.jpg — 第 2 月台：電扶梯出口、警示帶、屋頂撐桿。
20. https://commons.wikimedia.org/wiki/File:Roof_structure_over_platforms_at_THSR_Taichung_Station_01.jpg — 屋頂空間桁架與撐桿節點。
21. https://commons.wikimedia.org/wiki/File:Girl_walking_with_blue_suitcase_at_the_platform_level_of_THSR_Taichung_Station_20220530.jpg — 月台與通過線之間的隔牆。
22. https://commons.wikimedia.org/wiki/File:View_of_Tracks_from_the_south_end_of_Platform_of_the_THSR_Taichung_Station.jpg — 月台南端與藍綠色鋼桁架橋。

轉乘
23. https://commons.wikimedia.org/wiki/File:Moving_sidewalks_from_TRA_Xinwuri_to_THSR_Taichung_20181129.jpg — 臺鐵通廊的電動步道。
24. https://commons.wikimedia.org/wiki/File:TRA_Xinwuri_Station_hall_and_MRT_HSR_Taichung_Station_exit_20201116.jpg — 新烏日站大廳內的捷運入口。
25. https://commons.wikimedia.org/wiki/File:View_of_Taichung_Metro_HSR_Taichung_Station_from_THSR_Taichung_Station_01.jpg — 捷運站波浪形屋頂。
26. https://commons.wikimedia.org/wiki/File:Bus_station_in_THSR_Taichung_Station_01.jpg — 1F 客運轉運站候車大廳。
27. https://commons.wikimedia.org/wiki/File:Bus_Platform_at_Entrance_6,_THSR_Taichung_Station_20181129.jpg — 客運月台站牌柱與出口 6。

官方平面圖（SVG，可直接在瀏覽器開啟）
- 1F：https://www.thsrc.com.tw/ArticleContent/3301e395-46b8-47aa-aa37-139e15708779/assets/199c6b3b-a1b0-4935-8f24-a02c1d7ca1ea.svg
- 2F：https://www.thsrc.com.tw/ArticleContent/3301e395-46b8-47aa-aa37-139e15708779/assets/ad2daf48-7b50-4367-bb9f-c1b861076926.svg
- 3F：https://www.thsrc.com.tw/ArticleContent/3301e395-46b8-47aa-aa37-139e15708779/assets/b1053566-b6cb-471c-ac33-dedfcaa9d174.svg

---

## 尚未解決／需要現場或更多資料確認的項目
- 精確樓層高程、月台長寬、柱距 — 未找到任何官方數字，全為估計。
- 站體 420 × 50 × 30 m 僅中文維基一處；與衛星量得的屋頂長約 340 m 不一致（420 m 可能含屋頂外的月台端與結構）。
- 屋頂的梭形鼓出量（中段 70–78 m vs. 兩端 50 m）受衛星影像傾斜影響，誤差較大。
- 每組閘門的實際通道數、客運月台 6–10 是否存在、各月台東西側分布。
- 2A／2B 的內外側、月台上是否有密閉候車室。
- 沒有下載官方「導覽地圖 PDF」與「轉乘資訊地圖 PDF」（依指示不下載檔案）；這兩份可能含更精確的配置。

---

## Sources

官方
- https://www.thsrc.com.tw/ArticleContent/3301e395-46b8-47aa-aa37-139e15708779 （高鐵台中站資訊：樓層導覽、設施圖例、商店名單、公車月台、停車場、臺鐵轉乘說明）
- https://www.thsrc.com.tw/ArticleContent/3301e395-46b8-47aa-aa37-139e15708779/assets/199c6b3b-a1b0-4935-8f24-a02c1d7ca1ea.svg （1F 平面圖）
- https://www.thsrc.com.tw/ArticleContent/3301e395-46b8-47aa-aa37-139e15708779/assets/ad2daf48-7b50-4367-bb9f-c1b861076926.svg （2F 平面圖）
- https://www.thsrc.com.tw/ArticleContent/3301e395-46b8-47aa-aa37-139e15708779/assets/b1053566-b6cb-471c-ac33-dedfcaa9d174.svg （3F 平面圖）

百科
- https://zh.wikipedia.org/zh-tw/高鐵台中站
- https://en.wikipedia.org/wiki/Taichung_HSR_station
- https://ja.wikipedia.org/wiki/高鉄台中駅
- https://zh.wikipedia.org/zh-tw/新烏日車站

Wikimedia Commons 分類（照片逐張檢視）
- https://commons.wikimedia.org/wiki/Category:THSR_Taichung_Station
- https://commons.wikimedia.org/wiki/Category:Interior_of_Taichung_Station_(THSR)
- https://commons.wikimedia.org/wiki/Category:Platforms_at_Taichung_Station_(THSR)
- https://commons.wikimedia.org/wiki/Category:Skyway_between_Taichung_Station_(THSR)_and_Xinwuri_Station
- https://commons.wikimedia.org/wiki/Category:HSR_Taichung_Bus_Terminal
- https://commons.wikimedia.org/wiki/Category:THSR_Taichung_Station_at_night
- https://commons.wikimedia.org/wiki/Category:HSR_Taichung_Station_(Taichung_Metro)
- 第 8 節所列各 File: 頁面，以及下列另外檢視過的檔案：
  - File:THSR_Taichung_Station_and_TRA_New_Wurih_Station_20111008a.JPG
  - File:THSR_Taichung1.JPG
  - File:Entrance_2,_THSR_Taichung_Station_20220101.jpg
  - File:1A_Entrance_of_THSR_Taichung_Station.jpg
  - File:Drop-off_Area_of_THSR_Taichung_Station_01.jpg
  - File:Northwest_Court_Stair_to_2nd_Floor_of_THSR_Taichung_Station.JPG
  - File:THSR_Taichung_Station_2.jpg
  - File:Entrance_3_of_THSR_Taichung_Station.jpg
  - File:Back_side_of_THSR_Taichung_Station_at_night_01.jpg
  - File:THSR_Taichung_Station_at_night.jpg
  - File:台中烏日高鐵站_-_panoramio_(3).jpg
  - File:20220717_高鐵臺中站車站大廳_01/02/04/05/06.jpg
  - File:20230603_Interior_of_Taichung_Station_(THSR)_03/05/07/11/13.jpg
  - File:Concourse_of_HSR_Taichung_Station_20210217_01.jpg
  - File:Concourse_of_HSR_Taichung_Station.JPG
  - File:Concourse_of_THSR_Taichung_Station_01/06/08.jpg
  - File:Concourse_of_THSR_Taichung_Station_behind_the_Ticket_barrier.jpg
  - File:Scene_in_THSR_Taichung_Station.jpg
  - File:In_the_THSR_Taichung_Station.jpg
  - File:THSR_Taichung_Station_3.jpg
  - File:Info_boards_and_displays_in_THSR_Taichung_Station.jpg
  - File:Passenger_Service_Counter,_THSR_Taichung_Station_20201212.jpg
  - File:Exit_1A,_THSR_Taichung_Station_20201230.jpg
  - File:Exit_4B,_THSR_Taichung_Station_20201230.jpg
  - File:臺中高鐵候車大廳.JPG
  - File:臺中高鐵驗票閘門.JPG
  - File:Structure_over_Platform_of_the_THSR_Taichung_Station.jpg
  - File:Platforms_at_THSR_Taichung_Station_03.jpg
  - File:Southbound_platform_of_THSR_Taichung_Station_01.jpg
  - File:Platform_at_Taichung_Station_(THSR)_20240108_151651.jpg
  - File:Platform_1,_THSR_Taichung_Station_20180825.jpg
  - File:South_end_of_platform_level_of_THSR_Taichung_Station_01.jpg
  - File:Scene_on_platforms_of_THSR_Taichung_Station.jpg
  - File:Tracks_in_THSR_Taichung_Station.jpg
  - File:Details_of_some_space_frame_structures_and_overhead_line_facilities_at_the_THSR_Taichung_Station_ca._2024.png
  - File:TRA_New_Wurih_Station_under_construction_20070111.jpg
  - File:Skyway_between_Taichung_Station_(THSR)_and_TRA_New_Wurih_Station_2007-01-07.jpg
  - File:2020-11-20_MRT_train_leaving_HSR_Taichung_Station_(Taichung_Metro).jpg
  - File:台中捷運G17站2017年10月工程.jpg
  - File:臺中捷運新烏日站2016年12月工程.jpg
  - File:At_the_Bus_Station_of_THSR_Taichung_Station_03.jpg
  - File:Entrance_6,_THSR_Taichung_Station_20190817.jpg
  - File:Entrance_7,_THSR_Taichung_Station_20180825.jpg

地圖／衛星
- https://www.openstreetmap.org/#map=17/24.11170/120.61600
- https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=120.6125,24.1088,120.6195,24.1150&bboxSR=4326&imageSR=3857&size=1200,1160&format=jpg&f=image
- https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=120.6140,24.1118,120.6180,24.1142&bboxSR=4326&imageSR=3857&size=1280,842&format=jpg&f=image
- https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=120.6140,24.1094,120.6180,24.1118&bboxSR=4326&imageSR=3857&size=1280,842&format=jpg&f=image

僅由搜尋摘要取得、原頁未能開啟（可信度低）
- https://www.dcard.tw/@eptw/post/259315651 （「梭子」造型、基地 12 公頃、樓地板 11 萬 m²、10 個出口等說法；頁面回傳 403）
- https://www.businesstoday.com.tw/article/category/183030/post/202404150018/ （稱翁祖模建築師設計；僅搜尋摘要）
