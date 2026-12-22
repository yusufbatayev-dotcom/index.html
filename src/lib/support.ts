import { apps, categories, categoryName, games } from "./catalog";
import { currencyFor, estimateRubles, MAX_UNITS, quoteFor, unitLabel, type PriceSource } from "./currencies";
import { manager } from "./telegram";
import { fundingLabels, money, orderNumber, orderStates, type Member, type Purchase, type Offer, type SupportContext, type Topup } from "./types";

export type HelpOrder = Pick<Purchase, "id" | "category" | "status" | "title" | "quantity" | "total" | "payment"> & {
  escrow?: { sellerConfirmedAt: number | null; buyerConfirmedAt: number | null };
};
type Product = PriceSource & Pick<Offer, "title">;
export type HelpRequest = {
  question: string;
  account: Pick<Member, "balance" | "bonus">;
  order?: HelpOrder;
  sale?: boolean;
  products?: Product[];
  topup?: Pick<Topup, "status" | "amount" | "ref">;
  previous?: SupportContext | null;
};
export type Answer = { body: string; context: SupportContext };
const say = (body: string, context: SupportContext = {}): Answer => ({ body, context });
const clean = (value: string) => value.toLowerCase().replace(/ё/g, "е").replace(/(\d)[\s\u00a0]+(?=\d{3}(?:\D|$))/g, "$1").replace(/[^а-яa-z0-9]+/g, " ").trim();

// Match multi-word names and common inflections before falling back to the directory's aliases.
const hints: [RegExp, string][] = [
  [/роб[ау]кс|робу[кхс]|робл[оа]к|роблокс|роблоx|robux|roblox|рбк/, "roblox"],
  [/кс ?2|cs ?2|кс го|контр ?страйк|counter ?strike|ксго/, "cs2"],
  [/стан[дт]о|ст[еэ]н[дт]о|голд|standoff/, "standoff"],
  [/брав[ло]|бравлстар|brawl|гем(?:ы|а|ов)|бравл пас/, "brawl"],
  [/майнкрафт|майн кр|minecraft|майнкоин/, "minecraft"],
  [/геншин|генш[ыи]н|благословение полой луны|примогем|genshin/, "genshin"],
  [/фортн|fortnite|в ?бакс|v ?bucks/, "fortnite"],
  [/п[уа]бг|п[ау]бдж|пубдж|pubg|юси|(?:^| )uc(?: |$)/, "pubg"],
  [/дискорд|discord|нитро|nitro/, "discord"],
  [/стим|steam/, "steam"],
  [/chat ?gpt|чат ?джипити|гпт|chatgpt|openai/, "chatgpt"],
  [/спотиф|spotify/, "spotify"], [/ют[ую]б|youtube/, "youtube"], [/шарк кард|гта|gta/, "gta"],
  [/дота|dota/, "dota"], [/валора[нт]|valorant/, "valorant"],
  [/телеграм|телеге|телегу|\btelegram\b|(?:^| )тг(?: |$)|звезд|старс|(?:^| )stars(?: |$)/, "telegram"],
];
const names = categories.flatMap((category) => [category.name, category.id, ...category.aliases.split(" ")]
  .map(clean).filter((word) => word.length >= 3 && !["пополнить", "баланс", "деньги", "кошелек", "премиум", "плюс", "карты", "музыка", "онлайн", "донат"].includes(word))
  .map((word) => ({ id: category.id, word }))).sort((a, b) => b.word.length - a.word.length);
function identify(text: string) {
  const hint = hints.find(([re]) => re.test(text));
  if (hint) return hint[1];
  return names.find(({ word }) => ` ${text} `.includes(` ${word} `))?.id;
}

export function askedOrderId(question: string): number | undefined {
  const found = question.toLowerCase().match(/(?:заказ[ауоме]*|заявк[ауеи]|номер|№|#)\s*[:#№-]?\s*(\d{1,10})\b|^\s*(\d{5,10})\s*$/u);
  if (!found) return;
  const number = Number(found[1] ?? found[2]);
  return number > 10000 && number - 10000 <= 2147483647 ? number - 10000 : -1;
}

function productAnswer(id: string, text: string, products: Product[]) {
  const name = categoryName(id);
  const all = products.filter((o) => o.category === id).sort((a, b) => a.price - b.price);
  if (!all.length) return say(`В разделе «${name}» пока нет объявлений. Цены назначают продавцы. Откройте раздел, чтобы разместить свой товар.`, { category: id, action: "sell" });
  const byMode = all.filter(p => p.mode && text.includes(clean(p.mode)));
  let matches = byMode.length ? byMode : all;
  const subscription = /подпис|премиум|premium|нитро|nitro|месяц| мес(?: |$)|на год|плюс|plus|(?:^| )(?:go|pro|го|про|basic)$/.test(text);
  const currency = /валют|гем|роб[ау]кс|robux|голд|монет|бакс|кристалл|юси|\buc\b/.test(text);
  const kind = subscription ? "Подписки" : /подарочн.*карт|гифт карт/.test(text) ? "Подарочные карты" : /звезд|старс|stars|пополни/.test(text) ? "Пополнение" : /ключ/.test(text) ? "Ключи" : currency ? "Игровая валюта" : undefined;
  if (kind && matches.some((o) => o.kind === kind)) matches = matches.filter((o) => o.kind === kind);
  const tier = /плюс|plus/.test(text) ? "plus" : /(?:^| )(?:go|го)(?: |$)/.test(text) ? "go" : /бейсик|basic/.test(text) ? "basic" : undefined;
  if (tier) {
    const tierMatches = matches.filter((item) => clean(item.title).split(" ").includes(tier));
    if (tierMatches.length) matches = tierMatches;
  }
  const budget = text.match(/(?:до|бюджет|дешевле|не дороже|на сумму) (\d+)/);
  const number = /на год|годов|двенадцать мес/.test(text) ? 12 : /полгода|шесть мес/.test(text) ? 6 : /три мес/.test(text) ? 3 : /(?:^| )месяц(?: |$)|один мес/.test(text) && !/\d/.test(text) ? 1 : Number(text.replace(/(?:кс|cs|дота|dota|стендофф|стандофф|standoff) ?2/g, "").match(/(?:^| )(\d+)(?: |$)/)?.[1]);
  let missing = false;
  if (budget) {
    matches = matches.filter((p) => p.price <= Number(budget[1]));
    if (!matches.length) return say(`Для ${name} нет подходящих вариантов до ${money(Number(budget[1]))}. Могу показать весь раздел.`, { category: id });
  } else if (number > 0) {
    const exact = matches.filter((p) => clean(p.title).split(" ").includes(String(number)));
    if (exact.length) matches = exact;
    else missing = true;
  }
  if (/самы. дорог|максимальн/.test(text)) matches = [...matches].reverse();
  const top = matches.slice(0, 3);
  if (!top.length) return say(`Уточните, какой товар для ${name} вас интересует.`, { category: id });
  const lead = missing ? `Такого номинала для ${name} сейчас нет. Вот доступные варианты:` : top.length === 1 ? `${name}: ${top[0].title} — ${money(top[0].price)}.` : `${name} — ${budget ? "варианты в вашем бюджете" : `цены от ${money(matches[0].price)}`}:`;
  const wantToBuy = /куп|оплат|заказ|взять|приобр/.test(text);
  const explanation = wantToBuy ? ` Откройте товар, нажмите «Купить» и выберите кошелёк или Telegram. При оплате через Telegram отправьте готовое сообщение менеджеру ${manager}.` : top.length > 1 || missing ? " Нажмите на подходящий товар, чтобы открыть его." : " Наличие и способ получения можно уточнить у менеджера перед оплатой.";
  return say(lead + explanation, { category: id, offers: top.map((o) => o.id) });
}

function statusAnswer(order: HelpOrder | undefined, asked: boolean, sale = false, cancel = false): Answer {
  if (!order) return say(asked ? "Не нашёл этот номер в ваших заказах. Проверьте номер в разделе «Заказы» и убедитесь, что вошли в нужный профиль." : "В этом профиле ещё нет таких заказов. Если вы уже общались с менеджером по поводу оплаты, напишите ему в том же чате Telegram.", { action: asked ? "orders" : "manager" });
  const label = `Заказ ${orderNumber(order.id)} · ${categoryName(order.category)} · ${order.title} × ${order.quantity}\n${orderStates[order.status]} · ${money(order.total)}\n`;
  let note: string;
  if (order.status === "held") {
    const own = sale ? order.escrow?.sellerConfirmedAt : order.escrow?.buyerConfirmedAt;
    const other = sale ? order.escrow?.buyerConfirmedAt : order.escrow?.sellerConfirmedAt;
    if (own) note = sale ? "Передача подтверждена. Деньги в резерве, ждём подтверждения покупателя. После этого выплата придёт на ваш баланс." : "Получение подтверждено. До выплаты ждём подтверждения передачи от продавца. Повторно оплачивать не нужно.";
    else if (sale) note = (other ? "Покупатель подтвердил получение. " : "Оплата в резерве. ") + "После передачи всего товара нажмите «Подтвердить передачу» в разделе «Продажи». Выплата поступит после двух подтверждений.";
    else note = (other ? "Продавец подтвердил передачу. " : "Деньги в резерве. ") + "Проверьте товар и только затем нажмите «Подтвердить получение». При проблеме откройте спор до выплаты.";
  }
  else if (order.status === "disputed") note = "Спор открыт, выплата приостановлена. Решение менеджера появится в заказе. До возобновления сделки подтверждения недоступны.";
  else if (order.status === "refunded") note = "Деньги возвращены на баланс покупателя в Lootix. Выплаты продавцу не было.";
  else if (sale && order.status === "pending") note = "Подтверждения оплаты ещё нет. Не передавайте товар, пока сумма не поступит в резерв.";
  else if (order.status === "pending") note = cancel
    ? "Если ещё не платили, откройте заказ и выберите «Отменить заявку». Если деньги отправлены, не отменяйте заказ — напишите менеджеру."
    : `Заявка создана. Отправьте её менеджеру ${manager} в Telegram. Если вы уже оплатили, дождитесь подтверждения в том же чате. Не переводите деньги повторно.`;
  else if (order.status === "cancelled") note = order.payment === "wallet" ? "Заказ отменён. Сумма возвращена на баланс." : "Заявка закрыта. Если вы уже перевели деньги, свяжитесь с менеджером и укажите номер заказа.";
  else if (order.status === "processing") note = "Сумма списана с баланса. Менеджер готовит товар. После выдачи вы получите уведомление здесь. Повторно оплачивать не нужно.";
  else if (sale) note = "Сделка завершена, деньги зачислены на баланс продавца.";
  else if (order.payment === "wallet") note = "Заказ оплачен с баланса Lootix. Откройте его, чтобы получить товар.";
  else note = "Оплата подтверждена менеджером. Откройте заказ, чтобы увидеть информацию о выдаче. Если что-то не так, продолжите переписку в Telegram.";
  return say(label + note, { orderId: order.id, action: order.payment === "telegram" ? "manager" : "orders" });
}

// All answers come from the shop's own directory, policies and the current session.
// No order contents, payment credentials or messages are sent to third parties.
export function answerSupport({ question, account, order, sale = false, previous, products = [], topup }: HelpRequest): Answer {
  const q = clean(question);
  const requested = askedOrderId(question) !== undefined;
  const pay = /оплат|платеж|способ.*плат|заплат|реквизит|оплот|payme|сбп|перев[ое]д|платить|платят|принимаете.*карт/.test(q);
  const problem = /не (?:приш|до[шх]|получ|работа|открыва|зачисл|активир|выда|поступ|видно|могу оплат)|ошибк|проблем|завис|неверн|невалидн|обман|задерж|оплатил|заплатил|перевел|перевела|уже оплат|дважды|списал|потерял|пропал/.test(q);
  const follow = /^(?:а |еще |на |тогда |и |по |за |для )|^\d+|дешевл|дороже|подешев|цен|тако[йе]|сколько|вариант/.test(q);
  const category = identify(q) ?? products.find(p => p.mode && q.includes(clean(p.mode)))?.category ?? (follow && previous?.category && !/цены на|статус|заказ|баланс|пополн/.test(q) ? previous.category : undefined);

  if (requested && !order) return statusAnswer(undefined, true);
  const moneyType = category && currencyFor(category);
  const currencyQuery = /робукс|robux|голд|gold|гем|кристалл|валют|в бакс|v bucks|алмаз|звезд|stars|юси|\buc\b|монет/.test(q);
  if (category && moneyType && (currencyQuery || /курс|калькулятор/.test(q)) && !/прода|возвр|оплатил|проблем|не приш|статус|заказ|спор|пополнить кошел/.test(q)) {
    const parsed = q.replace(/(?:стендофф|стандофф|standoff|cs|кс|дота|dota) ?2/g, "").match(/(?:^| )(\d{1,8})(?= |$)/);
    const n = Number(parsed?.[1] || moneyType.initial);
    if (n >= 1 && n <= MAX_UNITS && !/до \d|бюджет/.test(q)) {
      const info = quoteFor(category, products);
      const examples = products.filter((o) => o.category === category && o.currencyAmount === n).sort((a,b) => a.price - b.price).slice(0, 3);
      const note = info.sellers ? "Расчёт по текущим объявлениям. Точную цену устанавливает продавец." : "Это справочная стоимость, а не предложение о продаже. Для другого количества откройте калькулятор в разделе игры.";
      return say(`${categoryName(category)}: ${unitLabel(moneyType, n)} ≈ ${money(estimateRubles(n, info.rate))}. ${note}`, { category, offers: examples.map((o) => o.id) });
    }
  }
  if (/калькулятор|как (?:рассчитать|посчитать) (?:курс|цену)/.test(q)) return say("Выберите игру в калькуляторе на главной или откройте раздел игры. Введите количество валюты или бюджет в рублях — значение рядом изменится сразу. Справочный курс заменяется расчётом по объявлениям продавцов.", { action: "home" });
  if (/эскро|ескро|escrow|безопасн.*сдел|гарант сдел|защит.*сдел/.test(q)) return say("Lootix держит оплату в резерве. Продавец подтверждает передачу товара, а покупатель — получение после проверки. Только тогда деньги поступают на баланс продавца. Если есть проблема, до второго подтверждения нажмите «Открыть спор» в заказе.", { action: "escrow" });
  if (/спор|арбитраж|продавец.*молчит|покупатель.*молчит|не подтвержд/.test(q)) {
    if (order?.status === "disputed" || order?.status === "refunded") return statusAnswer(order, requested, sale);
    return say(`Откройте «Заказы», выберите оплаченную сделку и нажмите «Открыть спор». Опишите причину. Выплата остановится до решения менеджера. Материалы по спору можно отправить ${manager} в Telegram.`, { action: "manager", orderId: order?.id });
  }
  if (/в резерв|резерве|заморож|замороз|удержан|выплат|статус продаж|мои продажи|подтвердить (?:передач|получен)|когда.*(?:деньги|переведут)/.test(q)) {
    if (order) return statusAnswer(order, requested, sale);
    return say("Пока обе стороны не подтвердят сделку, сумма остаётся в резерве. Проверьте «Заказы» → «Продажи» или «Покупки». Списания по таймеру нет.", { action: "orders" });
  }
  if ((problem || /возврат|вернуть деньг|отмен/.test(q)) && order && ["held", "disputed", "refunded"].includes(order.status) && !/пополн|кошел|код входа/.test(q)) {
    if (order.status === "held") return say(`Не подтверждайте сделку ${orderNumber(order.id)}, если есть проблема. Нажмите «Открыть спор» и опишите ситуацию. Деньги останутся в резерве до решения менеджера. При возврате вся сумма зачисляется на кошелёк покупателя в Lootix.`, { action: "orders", orderId: order.id });
    return statusAnswer(order, requested, sale);
  }
  if (/достижен|ачивк|наград/.test(q)) return say("В профиле откройте «Достижения». Значки выдаются за публикации, избранное, покупку, продажу и оценку. Например, «Мир Roblox» откроется за объявление с конкретным режимом.", { action: "profile" });
  if (!/режим работы/.test(q) && /режим|плейс|place id|blox fruit|блокс фру|роблокс.*игр/.test(q) && !/сколько|цен|стоит/.test(q)) return say("В разделе Roblox выберите режим или найдите его по названию, ссылке или Place ID. Нет совпадений? Укажите своё название при публикации. Для общих товаров выберите «Весь Roblox».", { category: "roblox", action: "sell" });
  if (/создател|кто (?:сделал|разработал)|синяя галочка|тег dev/.test(q)) return say(`У владельца площадки ник «Создатель» с голубой галочкой и тегом DEV. Нажмите на ник под чатом поддержки на главной, чтобы открыть профиль, или свяжитесь с ${manager} в Telegram.`, { action: "manager" });
  if (/не (?:пришел|приходит|получил|дошел|прислали|получаю).*код|не пришло письмо|не приходит смс|нет кода|код не приш/.test(q)) return say(`Проверьте номер с кодом страны или адрес почты и папку «Спам». Новый код можно запросить через минуту. Действует только последний код. Если отправка недоступна, попробуйте другой канал или напишите ${manager}. Никому не сообщайте код.`, { action: "manager" });
  if (/войти|вход|телефон|смс|почт|регист|парол|авториз|подтверждени.*код/.test(q) && !/мошен|обман|безопас/.test(q)) return say("Нажмите «Войти», выберите почту или телефон и нажмите «Получить код». Введите шесть цифр на сайте в течение пяти минут. Если аккаунта ещё нет, он создастся после подтверждения. Поддержка никогда не просит ваш код.", { action: "profile" });
  const walletQuery = /кошел|баланс.*lootix|демобаланс|сколько.{0,14}денег|^мои деньги|средств на|не хвата/.test(q) || (q.includes("баланс") && !identify(q));
  const qr = /qr|кью ?ар|куар|кюар|ку эр|кр код|куар код|сбп|по коду банка/.test(q);
  const funding = qr || walletQuery || (!identify(q) && /пополн|закинуть|положить деньг|мой баланс|сколько на балансе/.test(q));
  if (funding && !/возврат|вернут|вывест|вывод|обналич|бонус|к[еэ]шб/.test(q)) {
    const balance = `Ваш баланс — ${money(account.balance)}.`;
    const status = topup ? ` Последняя заявка ${topup.ref} на ${money(topup.amount)}: ${fundingLabels[topup.status].toLowerCase()}.` : "";
    if (problem || /где.*пополн|статус|провер.*пополн|не зачис|деньги не|оплачен/.test(q)) {
      if (!topup) return say(`${balance} В этом профиле нет заявок на пополнение. Если вы отправили перевод, сообщите менеджеру ${manager} номер заявки. Не оплачивайте повторно.`, { action: "manager" });
      if (topup.status === "cancelled") return say(`${balance}${status} Если деньги уже отправлены, сообщите номер заявки менеджеру ${manager} в Telegram.`, { action: "manager" });
      if (topup.status === "credited") return say(`${balance}${status} Запись о зачислении доступна в кошельке во вкладке «История».`, { action: "wallet" });
      const next = topup.status === "review" ? `Менеджер проверит перевод. Отправьте номер заявки ${manager}, если ещё не сделали этого. Не оплачивайте повторно.` : `Откройте заявку в кошельке и нажмите «Проверить статус». Если перевод был через менеджера, нажмите «Я оплатил» и отправьте номер заявки ${manager}. Не платите повторно.`;
      return say(`${balance}${status} ${next}`, { action: "wallet" });
    }
    if (!qr && !/пополн|как |закинуть|положить/.test(q)) return say(balance + status + " Пополнить его можно по QR-коду в кошельке.", { action: "wallet" });
    return say(`${balance} Нажмите «Кошелёк», введите от 10 до 50 000 ₽ и выберите «Получить QR-код». Если откроется Telegram, отправьте готовую заявку ${manager} — менеджер пришлёт банковский QR-код. Зачисление происходит после подтверждения перевода.`, { action: "wallet" });
  }
  if (/безопас|гарант|мошен|скинуть пароль|данные карты|код из смс|скам/.test(q)) return say(`Сверяйте имя получателя: единственный менеджер Lootix — ${manager}. Уточните у него сумму и способ выдачи до оплаты. Не сообщайте пароли, CVV и коды из СМС. Если вас просят их назвать, прервите переписку.`, { action: "manager" });
  if (/возвр|вернут.*(?:деньг|средств|оплат)|деньги назад|рефанд/.test(q)) return say(`Возврат по оплате в Telegram рассматривает ${manager}. Напишите в исходном чате номер заказа${order?.payment === "telegram" ? ` ${orderNumber(order.id)}` : ""} и причину. Не отправляйте пароли и данные карты. Если деньги в резерве, откройте спор. При возврате сумма вернётся на баланс покупателя в Lootix.`, { action: "manager", orderId: order?.payment === "telegram" ? order.id : undefined });
  if (/отмен|аннулир|передумал/.test(q)) {
    if (order?.status === "processing") return say(`Заказ ${orderNumber(order.id)} уже оплачен. Для отмены обратитесь к ${manager}. После отмены сумма вернётся на баланс.`, { action: "manager", orderId: order.id });
    if (order?.status === "pending" || requested) return statusAnswer(order, requested, sale, true);
    return say(`Неоплаченную заявку можно отменить в «Заказах». Если вы уже перевели деньги, напишите менеджеру ${manager} в Telegram.`, { action: "orders" });
  }
  if (/телеграм.*не откры|не откры.*(?:тг|телеграм)|нет телеграм/.test(q)) return say(`Попробуйте открыть ссылку на менеджера в браузере или найдите ${manager} в приложении и скопируйте текст заявки из раздела «Заказы».`, { action: "manager" });
  if (problem && !/аккаунт|почт|парол|войти|вход/.test(q)) {
    const ref = order ? ` по заказу ${orderNumber(order.id)}` : "";
    const extra = order?.payment === "wallet" ? " Оплаченные с баланса товары выдаются через раздел «Заказы»." : "";
    return say(`Если оплата уже прошла, не платите повторно.${extra} Напишите ${manager} в Telegram${ref}. Укажите товар и опишите проблему. Менеджер проверит платёж и выдачу.`, { action: "manager", orderId: order?.id });
  }
  if (requested || /где.*(?:заказ|товар|покупк|ключ|заявк)|статус|мо[йияе].*(?:заказ|покупк|заявк)|последн.*заказ|истори.*покуп|провер.*заказ|^заказ(?:ы|а)?$|^покупки$/.test(q)) return statusAnswer(order, requested, sale);
  if (/кешбэк|кэшбэк|бонус|промокод|скидк/.test(q)) return say("Цены назначают сами продавцы. На объявления пользователей кэшбэк не начисляется. Достижения можно посмотреть в меню профиля.", { action: "profile" });
  if (/как (?:долго|быстро)|сколько (?:времени|ждать|идет)|через сколько|достав|выдач|срок|когда (?:получ|прид|будет)|где .*код|как получ|куда (?:при|посту)|активир.*код/.test(q)) return say(`При оплате через Telegram срок и способ получения согласуйте с ${manager} до перевода. Статус заявки смотрите в «Заказах», ответ менеджера — в личном чате Telegram. При оплате из кошелька товар выдаётся в заказе. Проверьте товар перед подтверждением получения.`, { action: "orders" });
  if (/время работы|круглосуточ|график|когда .*отве|до скольки|режим работы/.test(q)) return say(`Я отвечаю круглосуточно. Менеджер ${manager} отвечает лично в Telegram, время ожидания зависит от его доступности.`, { action: "manager" });
  if (/мене[дж]|оператор|админ|человек|свя[жз]|контакт|телефон|кому писать|кто (?:продавец|владелец)|саппорт|техподдержк|ваш (?:тг|телеграм)|жив(?:ая|ой)|^поддержка$|^тг$|служб.*поддержк|cyborg/.test(q) && !pay) return say(`Менеджер Lootix — ${manager}. Нажмите на имя, чтобы открыть личную переписку в Telegram. Если вопрос о заказе, укажите его номер.`, { action: "manager" });
  if (/вывест|вывод|обналич|снять деньг/.test(q)) return say("Баланс используется для покупок на сайте. Автоматического вывода нет. По вопросам возврата напишите менеджеру.", { action: "wallet" });
  if (/зарег|созда.*аккаунт|профил|аватар|сменить имя|никнейм|парол|почт|войти|вход|аккаунт|авториз/.test(q)) {
    if (/забыл|восстан|потер|не могу|ошиб/.test(q)) return say(`Для восстановления доступа обратитесь к ${manager}. Не отправляйте пароли, данные карты и коды входа.`, { action: "manager" });
    return say("Чтобы сохранить гостевой профиль, нажмите на аватар → «Мой профиль» → «Создать аккаунт». Подтвердите почту или телефон кодом. Там же можно изменить имя и аватар. Уже зарегистрированы? Нажмите «Войти» в меню профиля.", { action: "profile" });
  }
  if (/избран|сердеч|понравивш/.test(q)) return say("Нажмите на сердечко рядом с товаром или игрой. Найти сохранённые позиции можно в разделе «Избранное». Чтобы удалить товар, нажмите на сердечко ещё раз.", { action: "favorites" });
  if (/продат|продава|объявл|выстав|добавить товар|стать продав/.test(q)) return say("Для продажи откройте меню профиля → «Продать товар». Заполните описание, цену и данные для автовыдачи. Оплатить можно с баланса или через менеджера. Не публикуйте коды в описании и не передавайте пароли.", { action: "sell" });
  if (/цены на|прайс на|что есть|сколько стоит|какая цена|в какую цену/.test(q) && !category) return say("Уточните игру, приложение или товар. Например, «Сколько стоят 800 Robux?» или «Telegram Premium на месяц». Я проверю варианты в каталоге.", { action: "catalog" });
  const asksProduct = /цена|цену|сто[ия]|скольк|прайс|какие|тариф|налич|вариант|есть ли|звезд|премиум|premium|stars|старс|\d/.test(q);
  if ((pay && (!category || !asksProduct || /через (?:телеграм|тг|telegram)/.test(q))) || /куда перевести|как перевести|через (?:тг|телеграм|telegram)|как.*плат[яи]|как куп.* в (?:тг|телеграм|telegram)|^оплата$/.test(q)) return say(`Откройте товар → «Купить» → Telegram → «Оплатить через Telegram». В личке ${manager} отправьте готовое сообщение с номером заказа. Сначала уточните наличие и реквизиты. Сам переход деньги не списывает. Ещё можно оплатить заказ из кошелька Lootix, пополнив его по QR-коду.`, { action: "manager", orderId: order?.status === "pending" ? order.id : undefined });
  if (category) return productAnswer(category, q, products);
  if (/что (?:вы |здесь |у вас )?(?:можно )?(?:купить|заказать|продаете|есть)|что за (?:магазин|площадка)|какие (?:у вас )?(?:товары|игры|приложения)/.test(q)) return say(`В Lootix есть игровая валюта, подписки, пополнения, подарочные карты и ключи. Объявлений сейчас: ${products.length}. Есть разделы для ${games.length} игр и ${apps.length} приложений. Для какой игры или приложения подобрать товар?`, { action: "catalog" });
  if (/куп|приобр|оформ|как заказ|сделать заказ|хочу заказ|донат/.test(q)) return say(`Откройте нужную игру или сервис, выберите товар, нажмите «Купить». Для оплаты через менеджера выберите Telegram и отправьте сообщение ${manager}. Или выберите оплату с баланса Lootix.`, { action: "catalog" });
  if (/почем|цен|стоимост|скольк|товар|ассорт|каталог|налич|сервис|приложени|игр|подписк|ключи|карт[ыа]/.test(q)) return say(`Объявлений на площадке: ${products.length}. Есть разделы для ${games.length} игр и ${apps.length} приложений. Напишите название и номинал, например «1000 Gold Standoff 2», и я подберу варианты с ценами.`, { action: "catalog" });
  if (/спасибо|спс|благодар|понятно|^ок$|помогло|пока/.test(q)) return say("Пожалуйста! Если понадобится помощь, я здесь. У меня можно спросить цену, статус заказа или условия оплаты.");
  if (/привет|здрав|здра[вс]|добр|хай|помо[щг]|выруч|помоч|кто ты|что (?:ты )?умеешь|как дела|что за сайт|что такое lootix|как работает|hello|^hi$|^ку$/.test(q)) return say(`Здравствуйте! Я помощник магазина цифровых товаров Lootix. Назовите игру или приложение — подскажу цену. Ещё могу проверить заказ, объяснить, как оплатить покупку, или связать с менеджером ${manager}.`, { action: "catalog" });
  return say(`Не смог точно определить, о чём вопрос. Уточните название товара или номер заказа. Если нужен человек, напишите менеджеру ${manager} в Telegram.`, { action: "manager" });
}
