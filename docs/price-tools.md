# 台湾购物试算与复核

三项工具保留原有网址。2026-12-28 以台湾繁中市场为主，不为同义折数单独建页。

| 页面 | 新增价值与证据 | 视觉与操作 | 边界与维护 |
|---|---|---|---|
| /discount-value/ | 通用折扣计算替代固定券作为首屏入口。原价 1200、85 折封顶 100 与满千减 150 分别付 1100 和 1050。 | 实付条、折数速查表和六个切换入口。下方保留 KKday 历史案例。 | 整数分逐步取整。买送假设同价。刷卡回馈与即时折扣分开。 |
| /esim/ | 假设同规格 5 天早鸟价 515，另一方案 510 加手续费 30，每天差 5 元。 | 列表标出最低实付及每天成本，保留商品核对入口。 | 用户核对起算点、限速、热点和适用地区。早鸟价不叠券。富邦券按台北日期到期自动停止，点数依原机制复核。 |
| /store/agoda/ | 两家银行共五个卡别条件。税前 400 美元按 12% 上限 45，最多折 45。 | 卡别表、逐行试算与新台币含税总价比较。 | 银行表只作核对快照，不保证资格。未列门槛须另核对。美元不直接当台币。|

## 来源

- [玉山 Mastercard 条款](https://www.esunbank.com/zh-tw/personal/credit-card/discount/shopinfo?sno=3300)
- [台北富邦 Agoda 条款](https://cardpromote.taipeifubon.com.tw/promotion/Detail?sn=C000296)
- [台北富邦 DJB 活动](https://cardpromote.taipeifubon.com.tw/promotion/Detail?sn=C000299) 与 [DJB 商品页](https://djbcard.com/product/japan-esim-series/?djb-lang=zh_TW)

Agoda 的 checked 为两家同时复核的日期。只在两家仍符合条款时才更新，核对预订期限、入住日期、卡别与排除项、支付入口、上限及最低金额。超过 30 天隐藏美元试算，保留用户手填的最终价格。活动到期及过期算例仍需标明日期，不复用往期折扣码。

## 验收与增长观察

运行 npm test 和 npm run build。浏览器用 320、390、768、1280 像素宽度，检查横向溢出、切换、算例、非法值和跨日重新判断。GA4 的 estimate_complete 按 brand 和 placement 区分。折扣页只统计主动提交，快速切换只做预览。商家入口和来源凭证分别归入 merchant_outbound 和 source_open。均不上传填写金额或卡号。

GSC 在 2026-11-29 至 12-26 的全球展示基线分别为 31、27、10，三页均无点击。以各页重新抓取后首个完整日开始观察 28 天，分别看台湾搜索展示、点击、完成试算和商家出站。同步观察 DJB 跨年优惠退出的影响。

## 2026-12-31 条款复核

核对 [iHerb 台湾](https://tw.iherb.com/info/sales-and-offers)、[iHerb 香港](https://hk.iherb.com/info/sales-and-offers) 两地首购与满额条款，共四组。核对 [Klook 香港](https://www.klook.com/zh-HK/blog/klook-promo-code/) 的 ICBC 信用卡门槛、每月次数、折抵上限和活动期限。仅更新五组核对日期，未改动折扣、资格、期限或返佣判断。没有付款兑换。

## 试算入口与统计口径

按 GA4 的页面路径和事件名查询。首页与异动页都有直达链接，三项工具的路径分别是 `/discount-value/`、`/esim/`、`/store/agoda/`。正式域名与 www 子域名加载本站 GA4，本地与预览站跳过。事件只传固定标记，不传表单金额、日期、点数或卡号。

| 普通事件 | 计数条件 |
|---|---|
| `estimate_entry` | 点击首页或异动页的工具入口。异动页内部目录跳转不计。 |
| `estimate_view` | 前台首个输入框连续 1 秒露出至少一半，或用户先操作了工具。每个表单每次打开页面只记一次。 |
| `estimate_start` | 第一次实际编辑、换用不同折数快捷键或主动提交。单纯查看示例和切换模式不记。 |
| `estimate_error` | 每个表单首次主动提交未通过校验，不记录填写内容。 |
| `estimate_complete` | 主动提交且计算成功。连续提交同一结果只记一次，重新编辑或切换模式后可再记。 |
| `merchant_outbound` | 点击商家链接。条款链接单独记为 `source_open`。取消的点击和脚本点击不记。 |
| `estimate_outbound` | 上一行的子集。DJB、Airalo、iHerb 的当前结果或 Agoda 至少一份有效结果仍在时，点击对应的试算后商家入口。请勿与上一行相加。 |

## 2027-01-02 旅行 eSIM

访客常有两种起点。没有报价时，先比较同天数、同每日流量的公开标价和限速条件。已有报价时，直接比较付款页实付。需进一步验证的是访客能否在结账时拿到所见的价格。

- [日本 eSIM](https://promocodeasia.com/esim/) 允许只填早鸟价、粉丝链接折后价，可选另收手续费和天数。原价只用于比较原价、点数或券。示例为 515 元对 510 加 30 元，五天共省 25 元。若原链接更便宜，提示返回原链接。没有经过核实的粉丝专属链接，不能声称提供专属优惠。参考 [DJB 日本方案](https://djbcard.com/product/japan-esim-series/?djb-lang=zh_TW)。
- [Airalo](https://promocodeasia.com/store/airalo/) 展示 [公开活动规则](https://www.airalo.com/campaign/APBLOG15) 的美元算法，按美分算折抵。满 20 美元达到 3 美元上限。10、20、30 美元分别预估支付 8.50、17、27 美元。参考 [官方兑换步骤](https://www.airalo.com/zh-TW/help/affiliates-partnerships/JWVHG1H2NHJ7/how-do-i-redeem-a-discount-code/J6156QQH6MIJ)。地区和名额未知，仍归待复核，不开放复制。核对日期只表明查过公开规则。若规则变化，调整算法、示例和测试后再更新核对日期。超过 30 天或过期收起试算。
- DJB 询价记作 `djb_quote`，已有结果区链接仍为 `djb_estimator`。Airalo 用 `airalo_cap` 标识美元试算，未推断地区或资格。示例预览不记完成。商家直达 `airalo_plans` 和合作活动页 `airalo_campaign` 分开，查来源只记 `source_open`。所有试算均不上传输入值。
- 先查两页重抓日期，再对比完整周的台湾手机点击及 GA4 正式域名的试算、跳转用户。单独看粉丝链接词和其他查询。返回原贴文的访客可能已经解决问题，不能将没点本站商家链接一律算作失败。需另核对联盟成交，现有事件无法证明兑换成功。

原有 iHerb 台湾订单试算也按上表计数。其首页链接指向 `/store/iherb/#order-estimate`。当没有仍可供试算的台湾优惠时，首页隐藏该入口，品牌页收起表单。未匹配到券也能完成一次有效试算。

Agoda 的美元和台币表单各自计数。通用折扣页没有商家直达链接，DJB 页的 Klook 出站也不归给 DJB 试算。以上是事件次数，重新计算会使完成次数超过开始次数。若要回答有多少人完成试算或跳转，请按相同路径、时间和步骤查询用户数。出站点击无法证明商家加载、成交或佣金。

回归时将浏览器时区设为台北以外的时区，检查台北零点前后打开、切回旧标签、直接点商家，以及条款超过复核期的状态。日期变化后，异动页应收起旧到期清单，DJB 应清除失效的抵扣并保留报价，Agoda 仍可手填台币总价。断开统计脚本，重复上述操作，价格和链接应照常可用。

## 日本 eSIM 官网比价

[比价页](https://promocodeasia.com/esim/) 随正式重建刷新。原有 `daily-rebuild.yml` 排定台北时间 00:30 和 08:30 触发，实际查价时间以页面为准。切换天数、流量和起算条件只读当页数据。单张报价未计入额外刷卡费用。

- 只比同天数、每日 1 GB 或 2 GB 的台币在售价。来源和网址规则在 `src/lib/japan-esim.ts`，解析在 `src/lib/japan-prices.server.ts`。新增方案或商家改版时，核对官网实际选中的天数、流量、线路、起算日与降速。分享预览往往是起价，不能充当规格价格。
- YOYOGO 的活动价表按规格 ID 取单件价，折数只做一致性校验。满件、注册、点数奖励均不叠加。Citimobi、momobi 与 FLYSIM 检查商品选项、台币、可购买状态和同规格划线价。若 Citimobi 商品页连接失败，先读其[官方目录](https://citimobi.com.tw/feeds/meta-commerce.xml)。只取在售规格的单张价格，不用嵌套运费，也不从旧页面借用划线价。确认的特价使用直达商品页的公开链接，不承诺成交或返佣。
- 连接失败可标明上次查询的价格，不参加排名，也不重置查价时间。满 36 小时移除。下架、缺货、结构异常或币种不符时不沿用。无报价仍可查商家与手动试算。
- 运行 `npm run prices` 只读检查。用 `npm run prices -- --write` 可在全部来源有报价时保存离线样本。本地构建默认使用样本，过期时正常隐藏。要重新联网取价，把 `ESIM_FETCH` 设为 `1` 后执行 `npm run build`。发布前运行 `npm test`，抽查 5 天每日 1 GB 和 7 天每日 2 GB 的每条线路。
- GA4 用 `esim_compare_view` 记录看到报价，`esim_compare_change` 记录首次调整条件，`esim_compare_expand` 记录首次展开其他线路。`esim_compare_outbound` 属于 `merchant_outbound` 的子集，不计作 DJB 试算完成或商家成交。自定义事件不传价格、天数或网址。
