import Image from "next/image";
import { useState } from "react";
import { Check, ChevronRight, Trophy, ImagePlus, Info, LifeBuoy, LockKeyhole, LogOut, MessageCircleMore, Store } from "lucide-react";
import { apps, games } from "@/lib/catalog";
import { dealKinds, type DealKind, type Experience, type Offer } from "@/lib/types";
import { currencyFor, isCurrencyKind, quoteFor, suggestedPrice, unitLabel } from "@/lib/currencies";
import { LotPricing } from "./currency-calculator";
import { MarketLink, useMarket, type CalculatedLot } from "./market-context";
import { Avatar, Cover } from "./shared";
import { ManagerLink } from "./contact";
import { modeFromKey, modeKey } from "@/lib/modes";
import { ModeField } from "./modes";
import { CreatorBadge } from "./identity";
import { achievementList } from "@/lib/achievements";

export function ProfileForm() {
  const { data: { me, achievements }, show, send, pending, notify } = useMarket();
  const [name, setName] = useState(me.name);
  const [avatar, setAvatar] = useState(me.avatar);
  return <>
    <div className="profile-heading"><Avatar index={avatar} size={66} /><div><strong>{me.name}{me.developer && <CreatorBadge />}</strong><span>{me.email || me.phone || "Гостевой профиль"}</span></div></div>
    {me.developer && <MarketLink to="creator" className="text-action owner-preview">Публичный профиль<ChevronRight size={16} /></MarketLink>}
    <form className="dialog-form" onSubmit={async (e) => {
      e.preventDefault();
      if (!/^[\p{L}\d ._-]{2,28}$/u.test(name.trim())) { notify("Для никнейма используйте буквы, цифры, пробел, точку, подчёркивание или дефис", true); return; }
      if (await send({ action: "profile", name, avatar })) { show(null); notify("Профиль обновлён"); }
    }}>
      {!me.developer && <label>Имя на площадке<input required className="field" minLength={2} maxLength={28} value={name} onChange={(e) => setName(e.target.value)} /></label>}
      <fieldset><legend>Аватар</legend><div className="avatar-options">{Array.from({ length: 9 }, (_, index) => <button type="button" key={index} aria-label={`Аватар ${index + 1}`} aria-pressed={avatar === index} onClick={() => setAvatar(index)}><Avatar index={index} size={52} /></button>)}</div></fieldset>
      <button className="btn primary full" disabled={pending}>Сохранить изменения</button>
    </form>
    <button className="profile-awards" onClick={() => show({ type: "achievements" })}><Trophy size={20} />Достижения<span>{achievements.length} / {achievementList.length}</span><ChevronRight size={16} /></button>
    {!me.verified && <div className="save-profile"><LockKeyhole size={21} /><div><strong>Сохранить доступ к профилю</strong><p>Подтвердите почту или телефон одноразовым кодом, чтобы войти с другого устройства.</p>
      <button className="text-action" onClick={() => show({ type: "register" })}>Создать аккаунт<ChevronRight size={16} /></button>
    </div></div>}
    <MarketLink className="text-action dialog-link" to="listings"><Store size={17} />Мои объявления<ChevronRight size={16} /></MarketLink>
  </>;
}

export function Logout() {
  const { send, pending, navigate, show, notify } = useMarket();
  return <>
    <p className="muted">Покупки и сообщения сохранятся в аккаунте. Чтобы вернуться, войдите по коду из письма или SMS.</p>
    <div className="logout-buttons"><button className="btn secondary" onClick={() => show(null)}>Отмена</button><button className="btn primary" disabled={pending} onClick={async () => {
      if (await send({ action: "logout" })) { navigate("home"); notify("Вы вышли из аккаунта"); }
    }}><LogOut size={18} />Выйти</button></div>
  </>;
}

const covers = ["Монеты", "Звёзды", "Золото", "Самоцветы", "В-баксы", "Кристаллы", "Подписка", "Ключ", "Карта", "Значок категории"];
export function SellForm({ initialCategory, initialMode, initialQuote, edit }: { initialCategory?: string; initialMode?: Experience; initialQuote?: CalculatedLot; edit?: Offer }) {
  const { send, pending, navigate, notify, data, show, products } = useMarket();
  const [category, setCategory] = useState(edit?.category ?? initialCategory ?? "");
  const currency = currencyFor(category);
  const [kind, setKind] = useState<DealKind>(edit?.kind ?? currency?.kind ?? "Игровая валюта");
  const [units, setUnits] = useState(() => String(edit?.currencyAmount ?? initialQuote?.units ?? currency?.initial ?? ""));
  const [price, setPrice] = useState<string | null>(() => edit ? String(edit.price) : null);
  const [title, setTitle] = useState<string | null>(() => {
    if (!edit) return null;
    if (currency && edit.currencyAmount && edit.title === unitLabel(currency, edit.currencyAmount)) return null;
    return edit.title;
  });
  const [art, setArt] = useState(edit?.art ?? (initialMode?.id ? 9 : currency?.art ?? 9));
  const [mode, setMode] = useState<Experience | undefined>(edit?.mode ? modeFromKey(modeKey({ name: edit.mode, id: edit.placeId || undefined })) : initialMode);
  const forCurrency = !!currency && isCurrencyKind(category, kind);
  const reference = quoteFor(category, products, category === "roblox" ? mode : undefined, edit?.id);
  const suggested = forCurrency && units ? suggestedPrice(Number(units), reference.rate) : undefined;
  const rubles = price ?? String(suggested ?? "");
  const lotTitle = title ?? (forCurrency && Number(units) && currency ? unitLabel(currency, Number(units)) : "");

  function chooseCategory(id: string) {
    const next = currencyFor(id);
    const isCurrency = kind === "Игровая валюта" || forCurrency;
    setCategory(id);
    setUnits(next ? String(next.initial) : "");
    if (isCurrency) setKind(next?.kind ?? "Игровая валюта");
    if (!edit && art !== -1) setArt(isCurrency && next ? next.art : 9);
    if (!edit) setPrice(null);
  }
  function chooseKind(next: DealKind) {
    setKind(next);
    if (!edit && art !== -1) setArt(currency && isCurrencyKind(category, next) ? currency.art : 9);
    if (!edit) setPrice(null);
  }
  const [photo, setPhoto] = useState("");
  const [processing, setProcessing] = useState(false);
  async function selectPhoto(file: File) {
    if (!/image\/(jpeg|png|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
      notify("Выберите JPG, PNG или WebP размером до 8 МБ.", true); return;
    }
    setProcessing(true);
    try {
      const image = await createImageBitmap(file);
      if (Math.min(image.width, image.height) < 80) { image.close(); throw new Error("size"); }
      const canvas = document.createElement("canvas");
      const w = 840, h = 525;
      canvas.width = w; canvas.height = h;
      const ratio = Math.max(w / image.width, h / image.height);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#181927"; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(image, (w - image.width * ratio) / 2, (h - image.height * ratio) / 2, image.width * ratio, image.height * ratio);
      image.close();
      let encoded = canvas.toDataURL("image/jpeg", .86);
      if (encoded.length > 439000) encoded = canvas.toDataURL("image/jpeg", .6);
      if (encoded.length > 439000) throw new Error("size");
      setPhoto(encoded); setArt(-1);
    } catch { notify("Не удалось открыть файл. Нужна картинка не меньше 80 × 80 пикселей.", true); }
    finally { setProcessing(false); }
  }
  return <form className="dialog-form sell-form" onSubmit={async (e) => {
    e.preventDefault();
    if (category === "roblox" && !mode) { notify("Выберите режим Roblox или «Весь Roblox»", true); return; }
    if (forCurrency && !(Number(units) > 0)) { notify("Укажите количество валюты в лоте.", true); return; }
    if (!Number.isInteger(Number(rubles)) || Number(rubles) < 10 || Number(rubles) > 50000) { notify("Цена лота — от 10 до 50 000 ₽, без копеек.", true); return; }
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "").trim();
    if (field("title").length < 4 || field("description").length < 10 || ((!edit || field("delivery")) && field("delivery").length < 3)) {
      notify("Заполните название, описание и содержимое товара без лишних пробелов", true); return;
    }
    const created = await send({ action: "create", editId: edit?.id, photo: art === -1 && photo ? photo.split(",")[1] : undefined, category, ...(category === "roblox" ? { mode: mode?.name, placeId: mode?.id } : {}), kind, title: field("title"), currencyAmount: forCurrency ? Number(units) : undefined, price: Number(rubles), description: field("description"), delivery: field("delivery"), art });
    if (created?.listingId) {
      const unlocked = achievementList.filter((entry) => created.data.achievements.some((a) => a.id === entry.id) && !data.achievements.some((a) => a.id === entry.id));
      if (edit) { show(null); notify("Изменения сохранены"); return; }
      navigate("offer", created.listingId);
      notify(unlocked.length ? `Объявление опубликовано · Получено: ${unlocked.map(a => a.name).join(", ")}` : "Объявление опубликовано");
    }
  }}>
    <div className="sell-fields dialog-form">
    <div className="form-duo">
      <label>Игра или приложение<select aria-label="Игра или приложение" value={category} onChange={(e) => chooseCategory(e.target.value)} className="field" required>
        <option value="" disabled>Выберите категорию</option>
        {([games, apps] as const).map((group, i) => <optgroup key={i} label={i === 0 ? "Игры" : "Приложения"}>{[...group].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
      </select></label>
      <label>Тип товара<select name="kind" value={kind} onChange={(e) => chooseKind(e.target.value as DealKind)} className="field" required>{dealKinds.map((k) => <option value={k} key={k}>{k}</option>)}</select></label>
    </div>
    {category === "roblox" && <ModeField value={mode} onChange={setMode} />}
    {forCurrency && currency && <LotPricing currency={currency} quote={reference} units={units} price={rubles} setUnits={setUnits} setPrice={setPrice} manual={price !== null} />}
    <label>Название<input className="field" name="title" value={lotTitle} onChange={(e) => setTitle(e.target.value)} required minLength={4} maxLength={94} placeholder={category === "roblox" ? "Например, набор предметов для обмена" : "Например, подарочная карта на 1 000 ₽"} /></label>
    <label>Описание<textarea name="description" defaultValue={edit?.description} className="field" rows={3} required minLength={10} maxLength={1200} placeholder="Что получит покупатель? Укажите условия и регион активации." /></label>
    <fieldset><legend>Обложка товара</legend>
      <div className="custom-cover">
        {(photo || edit?.art === -1) && <button className="preview-cover" type="button" onClick={() => setArt(-1)} aria-pressed={art === -1} aria-label="Использовать своё изображение">
          <Image unoptimized width={110} height={68} alt="Ваша обложка" src={photo || `/api/listing-photo/${edit?.id}`} />
          {art === -1 && <Check size={14} />}
        </button>}
        <label className="add-picture"><ImagePlus size={20} /><span>{processing ? "Обрабатываем…" : photo || edit?.art === -1 ? "Заменить фото" : "Загрузить своё фото"}<small>JPG, PNG, WebP · до 8 МБ</small></span>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={processing || pending} onChange={(e) => {const file=e.target.files?.[0]; e.target.value=""; if (file) void selectPhoto(file);}} />
        </label>
      </div>
      <div className="art-options">{[9, 0, 1, 2, 3, 4, 5, 6, 7, 8].map((index) => <button type="button" aria-label={index === 9 && mode && category === "roblox" ? "Обложка режима" : covers[index]} aria-pressed={index === art} key={index} onClick={() => setArt(index)}>
        <Cover item={{ category: category || "roblox", placeId: category === "roblox" ? mode?.id : undefined, art: index }} />{index === art && <span><Check size={12} strokeWidth={3} /></span>}
      </button>)}</div>
    </fieldset>
    {!forCurrency && <label>Цена, ₽<input type="number" name="price" value={rubles} onChange={(e) => setPrice(e.target.value)} min={10} max={50000} step={1} required className="field" placeholder="От 10 до 50 000" /></label>}
    <label>Данные для автовыдачи<textarea className="field" required={!edit} name="delivery" rows={2} minLength={3} maxLength={1000} placeholder={edit ? "Оставьте пустым, чтобы не менять данные" : "Код или порядок передачи товара в игре"} /></label>
    <p className="form-caption">После резервирования оплаты эти данные увидит покупатель. Завершите передачу и подтвердите её в заказе. Деньги поступят после двух подтверждений. Не указывайте пароли и личные данные.</p>
    {!data.me.verified && <p className="form-caption guest-seller-note">Объявление привяжется к гостевому профилю. Чтобы сохранить доступ с другого устройства, подтвердите почту или телефон в профиле.</p>}
    </div>
    <div className="sell-footer"><button className="btn primary full lg" disabled={pending || processing}>{edit ? "Сохранить изменения" : "Опубликовать объявление"}</button></div>
  </form>;
}

export function Help({ rules }: { rules: boolean }) {
  const rows = rules ? [
    ["Эскроу Lootix", "Площадка резервирует оплаченную сумму. Продавец подтверждает передачу, покупатель — получение. Деньги поступают продавцу только после двух подтверждений. Это внутренний резерв, а не банковский счёт эскроу."],
    ["Споры и возвраты", "До второго подтверждения любой участник может открыть спор. До решения менеджера выплата заблокирована. Возврат зачисляется на баланс покупателя в Lootix. При возобновлении сделки необходимо снова получить оба подтверждения."],
    ["Оплата через Telegram", "Нажмите «Оплатить через Telegram» и отправьте готовую заявку менеджеру. Уточните наличие, сумму и способ выдачи до перевода. Сайт не списывает деньги автоматически."],
    ["Кошелёк Lootix", "Зачисляем средства после подтверждения перевода банком или менеджером. Баланс предназначен для покупок на сайте. Вывод в личный банк не предусмотрен."],
    ["Безопасность", "Проверяйте имя менеджера. Не передавайте пароли, коды из СМС и полные данные банковских карт. Не переводите деньги другим пользователям от имени Lootix."],
    ["Объявления пользователей", "Размещайте только собственные цифровые товары. Не указывайте в описании ключи, доступы к аккаунтам или чужие личные данные. Автовыдача одноразовая."],
  ] : [
    ["Как узнать цену игровой валюты?", "На главной выберите игру в калькуляторе или откройте её раздел. Введите количество валюты или сумму в рублях — второе поле пересчитается. Курс ориентировочный: используем медиану цен продавцов, а если объявлений нет, справочный курс. Цена покупки всегда указана в объявлении."],
    ["Когда продавец получит деньги?", "Откройте заказ в разделе «Покупки» или «Продажи». Продавец подтверждает передачу, покупатель — получение. Только после обоих действий деньги перейдут из резерва на баланс продавца."],
    ["Что делать, если товар не получен?", "Не подтверждайте получение. До завершения сделки откройте заказ, нажмите «Открыть спор» и укажите причину. Деньги останутся в резерве до решения менеджера."],
    ["Как оплатить заказ?", "Нажмите «Купить» и выберите Telegram. Нажмите «Оплатить через Telegram», отправьте сообщение менеджеру и дождитесь ответа. Или выберите «Кошелёк Lootix» и оплачивайте с баланса. Если денег не хватает, пополните его по QR-коду."],
    ["Как получить товар?", "Данные товара появятся в «Заказах» после резервирования оплаты. Для Telegram менеджер сначала сверит перевод. Не подтверждайте получение до проверки товара."],
    ["Как отменить заявку?", "Откройте «Заказы», выберите неоплаченную заявку и нажмите «Отменить заявку». Если деньги уже отправлены, напишите менеджеру и сообщите номер заказа."],
    ["Как работает кошелёк?", "Откройте баланс, введите от 10 до 50 000 ₽ и нажмите «Получить QR-код». Если QR ведёт в Telegram, отправьте заявку менеджеру и запросите банковский код. При ручной оплате нажмите «Я оплатил» и укажите номер заявки в чате менеджера. Зачисление происходит только после проверки платежа."],
    ["Как выбрать режим Roblox?", "Откройте Roblox, найдите название игры или вставьте ссылку roblox.com/games/… либо Place ID. Если режима ещё нет в каталоге, введите название и добавьте его при размещении объявления."],
    ["Как получить достижения?", "Нажмите на кубок в шапке или выберите «Достижения» в профиле. За выполнение условий значки открываются автоматически."],
    ["Как продать товар?", "В меню профиля нажмите «Продать товар». Заполните поля и опубликуйте объявление. Подтвердите передачу в «Заказах» → «Продажи». После подтверждения покупателем сумма поступит на ваш баланс Lootix. Вывод денег не предусмотрен."],
    ["Почему не приходит код?", "Проверьте адрес или номер с кодом страны. Если письмо не видно, загляните в папку «Спам». Новый код можно запросить через минуту. Действует только последний код. Если отправка недоступна, воспользуйтесь другим каналом."],
    ["Как войти с другого устройства?", "Откройте «Мой профиль» и нажмите «Создать аккаунт». Подтвердите почту или номер телефона, затем на новом устройстве запросите код для входа."],
  ];
  return <>
    <div className="tip-box">{rules ? <Info size={20} /> : <LifeBuoy size={20} />}<span>Менеджер Lootix — <ManagerLink />. Нажмите на имя, чтобы открыть личный чат в Telegram.</span></div>
    <div className="faq">{rows.map(([q, a], index) => <details key={q} open={index === 0}><summary>{q}<ChevronRight size={17} /></summary><p>{a}</p></details>)}</div>
    <MarketLink className="btn secondary full" to="chats" value="support"><MessageCircleMore size={18} />Чат с поддержкой</MarketLink>
  </>;
}
