import { useState } from "react";
import { ArrowDownUp, ChevronDown, ChevronRight, Heart, MessageCircleMore, PackageOpen, Plus, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, Store, X, Zap } from "lucide-react";
import { categories, categoryMap, categoryName, searchCategories, searchOffers } from "@/lib/catalog";
import { dealKinds, money, type Offer } from "@/lib/types";
import { MarketLink, useMarket, type CalculatedLot } from "./market-context";
import { AppIcon, Avatar, Cover, Crumbs, Empty, Favorite, Rating } from "./shared";
import { GroupPair, PopularStrip, PromoCarousel, TileGrid } from "./directory";
import { currencyFor, currencyLabel, rateText } from "@/lib/currencies";
import { CurrencyCalculator } from "./currency-calculator";
import { EscrowLink } from "./escrow";
import { HelpPanel } from "./contact";
import { CreatorBadge } from "./identity";
import { ModeImage, ModePicker, RobloxRail, useModeMatches } from "./modes";
import { modeKey, modeFromKey, sameMode } from "@/lib/modes";

function ProductCard({ item }: { item: Offer }) {
  const { show, data: { me }, people } = useMarket();
  const own = me.id === item.seller;
  return <article className="product-card">
    <MarketLink to="offer" value={item.id} className="product-card-link">
      <Cover item={item} />
      <div className="card-info">
        <div className="card-category"><AppIcon id={item.category} size={19} /><span>{item.mode || categoryName(item.category)}</span>{people.get(item.seller)?.developer && <CreatorBadge />}</div>
        <h3>{item.title}</h3>
      </div>
    </MarketLink>
    <div className="card-actions">
      <MarketLink to="offer" value={item.id} className="card-price">{money(item.price)}</MarketLink>
      {own ? <MarketLink to="offer" value={item.id} className="quick-buy">Открыть</MarketLink> :
        <button className="quick-buy" title={`Купить ${item.title}`} onClick={() => show({ type: "checkout", product: item.id, quantity: 1 })}><ShoppingBag size={15} strokeWidth={2.1} />Купить</button>}
    </div>
    <Favorite id={item.id} />
  </article>;
}

export function ProductGrid({ items }: { items: Offer[] }) {
  return <div className="product-grid">{items.map((item) => <ProductCard key={item.id} item={item} />)}</div>;
}

function NoPosts({ category, mode, calculated }: { category?: string; mode?: ReturnType<typeof modeFromKey>; calculated?: CalculatedLot }) {
  const { show } = useMarket();
  if (category && currencyFor(category)) return <div className="market-blank">
    <div className="market-blank-icon"><Store size={26} /></div>
    <div><h3>Объявлений пока нет</h3><p>{mode ? `Предложите первый товар для ${mode.name}.` : 'Разместите первое объявление в этом разделе.'}</p></div>
    <button className="btn secondary" onClick={() => show({type: "sell", category, experience: mode, calculated})}><Plus size={18} />Добавить товар</button>
  </div>;
  return <div className="post-empty"><Empty icon={Store} title="Объявлений пока нет" text={mode ? `Предложите первый товар для ${mode.name}.` : "Разместите свой товар, чтобы его увидели другие игроки."}>
    <button className="btn primary" onClick={() => show({ type: "sell", category, experience: mode })}><Plus size={18} />Добавить товар</button>
  </Empty></div>;
}

export function Home() {
  const { products } = useMarket();
  return <>
    <div className="home-intro"><PromoCarousel /><HelpPanel /></div>
    {!!products.length && <section className="latest-offers">
      <div className="section-bar"><h2><ShoppingBag className="title-icon" size={23} />Новые объявления</h2>
      <MarketLink to="browse" className="view-link">Все товары<ChevronRight size={17} /></MarketLink></div>
      <ProductGrid items={products.slice(0, 4)} />
    </section>}
    <CurrencyCalculator />
    <PopularStrip />
    <RobloxRail />
    <GroupPair />
    <MarketLink to="browse" className="btn secondary wide-more">Все объявления<ChevronRight size={18} /></MarketLink>
  </>;
}

function FilteredProducts({ items }: { items: Offer[] }) {
  const [kind, setKind] = useState("Все");
  const [sort, setSort] = useState("recommended");
  const [limit, setLimit] = useState(12);
  const [showPrice, setShowPrice] = useState(false);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [otherSellers, setOtherSellers] = useState(false);
  const { data: { me } } = useMarket();
  const kinds = ["Все", ...dealKinds.filter((k) => items.some((p) => p.kind === k))];
  const filter = kinds.includes(kind) ? kind : "Все";
  const filtered = items.filter((p) => (filter === "Все" || p.kind === filter) && (!min || p.price >= Number(min)) && (!max || p.price <= Number(max)) && (!otherSellers || p.seller !== me.id));
  if (sort === "asc") filtered.sort((a, b) => a.price - b.price);
  if (sort === "desc") filtered.sort((a, b) => b.price - a.price);
  if (sort === "new") filtered.sort((a, b) => b.createdAt - a.createdAt);
  if (sort === "name") filtered.sort((a, b) => a.title.localeCompare(b.title, "ru"));
  function clear() {
    setKind("Все"); setSort("recommended"); setMin(""); setMax(""); setLimit(12); setOtherSellers(false);
  }
  return <div className="offers-results">
    {kinds.length > 1 && <div className="pill-list">{kinds.map((k) => <button key={k} aria-pressed={filter === k} onClick={() => { setKind(k); setLimit(12); }}>{k}</button>)}</div>}
    <div className="sort-bar">
      <button className={`sort-control ${min || max || otherSellers || showPrice ? "selected" : ""}`} aria-expanded={showPrice} onClick={() => setShowPrice(!showPrice)}><SlidersHorizontal size={17} />Фильтры{(min || max || otherSellers) && <span className="filter-dot" />}</button>
      <span className="sort-count">Найдено: {filtered.length}</span>
      <div className="sort-control sort-select"><ArrowDownUp size={17} />
        <select value={sort} onChange={(e) => { setSort(e.target.value); setLimit(12); }} aria-label="Сортировка">
          <option value="recommended">По умолчанию</option><option value="asc">Сначала дешевле</option><option value="desc">Сначала дороже</option><option value="new">Сначала новые</option><option value="name">По названию</option>
        </select><ChevronDown size={16} />
      </div>
    </div>
    {showPrice && <div className="extended-filter">
      <label>Цена, ₽</label>
      <div className="price-pair">
        <input className="field" inputMode="numeric" value={min} placeholder="От" aria-label="Минимальная цена" onChange={(e) => setMin(e.target.value.replace(/\D/g, "").slice(0, 7))} />
        <span>—</span><input className="field" inputMode="numeric" value={max} placeholder="До" aria-label="Максимальная цена" onChange={(e) => setMax(e.target.value.replace(/\D/g, "").slice(0, 7))} />
      </div>
      <label className="check"><input type="checkbox" checked={otherSellers} onChange={(e) => setOtherSellers(e.target.checked)} />Скрыть мои объявления</label>
      <button className="text-action" onClick={clear}>Сбросить</button>
      <button className="close-filter" aria-label="Скрыть фильтры" onClick={() => setShowPrice(false)}><X size={18} /></button>
    </div>}
    {filtered.length ? <>
      <ProductGrid items={filtered.slice(0, limit)} />
      {filtered.length > limit && <button className="btn secondary wide-more" onClick={() => setLimit(limit + 12)}>Показать ещё<ChevronDown size={18} /></button>}
    </> : <Empty icon={SlidersHorizontal} title="Нет подходящих предложений" text="Попробуйте изменить цену или тип товара."><button className="btn secondary" onClick={clear}>Сбросить фильтры</button></Empty>}
  </div>;
}

function UnknownItem() {
  return <Empty icon={PackageOpen} title="Предложение недоступно" text="Возможно, товар уже продан или продавец снял его с продажи."><MarketLink className="btn primary" to="home">На главную</MarketLink></Empty>;
}

export function CatalogPage() {
  const { view, value, data, products, show } = useMarket();
  const modes = useModeMatches(view === "find" ? value : "", 8);
  const [calculated, setCalculated] = useState<CalculatedLot>();
  if (view === "favorites") {
    const saved = categories.filter((c) => data.favorites.includes(`cat:${c.id}`));
    const items = products.filter((p) => data.favorites.includes(p.id)).sort((a, b) => data.favorites.indexOf(a.id) - data.favorites.indexOf(b.id));
    return <>
      <Crumbs><span>Избранное</span></Crumbs>
      <div className="page-heading"><h1>Избранное</h1></div>
      {saved.length + items.length === 0 && <Empty icon={Heart} title="Здесь пока пусто" text="Нажмите на сердечко рядом с игрой, приложением или товаром, чтобы сохранить их здесь."><MarketLink className="btn primary" to="home">К покупкам</MarketLink></Empty>}
      {!!saved.length && <div className="saved-tiles"><h2>Игры и приложения</h2><TileGrid items={saved} removable /></div>}
      {!!items.length && <><h2 className="sub-title">Товары</h2><FilteredProducts items={items} /></>}
    </>;
  }
  if (view === "find") {
    const items = searchOffers(products, value);
    const found = searchCategories(value);
    return <>
      <Crumbs><span>Поиск</span></Crumbs><div className="page-heading"><h1>Поиск: «{value}»</h1></div>
      {!!found.length && <div className="saved-tiles"><h2>Игры и приложения</h2><TileGrid items={found} /></div>}
      {!!modes.length && <div className="saved-tiles"><h2>Режимы Roblox</h2><div className="mode-choices">{modes.map(m => <MarketLink key={modeKey(m)} to="mode" value={modeKey(m)} className="mode-choice"><span className="choice-icon"><ModeImage mode={m} /></span><span className="choice-label">{m.name}</span><ChevronRight size={16} /></MarketLink>)}</div></div>}
      {items.length ? <><h2 className="sub-title">Товары</h2><FilteredProducts items={items} /></> : found.length || modes.length ? null : <Empty title="Ничего не найдено" icon={Search} text="Попробуйте более короткий запрос или выберите категорию в каталоге."><MarketLink className="btn secondary" to="home">Открыть каталог</MarketLink></Empty>}
    </>;
  }
  if (view === "mode") {
    const game = modeFromKey(value);
    const items = products.filter((p) => p.category === "roblox" && sameMode(p, game));
    return <>
      <Crumbs><MarketLink to="category" value="roblox">Roblox</MarketLink><ChevronRight size={15} /><span>{game.name}</span></Crumbs>
      <div className="page-heading mode-heading">
        <h1><span className="choice-icon"><ModeImage mode={game} /></span>{game.name}</h1>
        <button className="btn primary" onClick={() => show({ type: "sell", category: "roblox", experience: game, calculated })}><Plus size={18} />Продать товар</button>
      </div>
      <CurrencyCalculator category="roblox" experience={game} onEstimate={setCalculated} />
      <div className="section-bar listings-title"><h2>Объявления<span className="category-count">{items.length}</span></h2></div>
      {items.length ? <FilteredProducts items={items} /> : <NoPosts category="roblox" mode={game} calculated={calculated} />}
      <RobloxRail />
    </>;
  }
  if (view === "category") {
    const category = categoryMap.get(value);
    if (!category) return <UnknownItem />;
    const items = products.filter((p) => p.category === value);
    return <>
      <Crumbs><MarketLink to={category.group}>{category.group === "games" ? "Игры" : "Приложения"}</MarketLink><ChevronRight size={15} /><span>{category.name}</span></Crumbs>
      <div className="page-heading category-heading">
        <h1><AppIcon id={category.id} size={68} priority /><span>{category.name}</span></h1>
        <div className="page-buttons"><Favorite id={`cat:${value}`} label /><button type="button" className="btn primary category-sell" onClick={() => show({ type: "sell", category: value, calculated })}><Plus size={18} />Продать</button></div>
      </div>
      <CurrencyCalculator category={value} onEstimate={setCalculated} />
      {value === "roblox" && <ModePicker />}
      {currencyFor(value) && <div className="section-bar listings-title"><h2>Объявления<span className="category-count">{items.length}</span></h2></div>}
      {items.length ? <FilteredProducts items={items} /> : <NoPosts category={value} calculated={calculated} />}
    </>;
  }
  return <>
    <Crumbs><span>Все товары</span></Crumbs>
    <div className="page-heading"><h1>Все товары</h1><button className="btn primary" onClick={() => show({ type: "sell" })}><Plus size={18} />Продать товар</button></div>
    {products.length ? <FilteredProducts items={products} /> : <NoPosts />}
  </>;
}

export function ProductPage() {
  const { value, data: { me, listings }, products, show, send, pending, notify, people } = useMarket();
  const item = listings.find((l) => l.id === value);
  if (!item) return <UnknownItem />;
  const own = item.seller === me.id;
  const seller = people.get(item.seller);
  const more = products.filter((p) => p.category === item.category && item.id !== p.id).slice(0, 4);
  const active = item.state === "active";
  const currency = currencyFor(item.category);
  const mode = item.mode ? modeKey({ name: item.mode, id: item.placeId || undefined }) : undefined;
  return <>
    <Crumbs><MarketLink to="category" value={item.category}>{categoryName(item.category)}</MarketLink><ChevronRight size={15} /><span>{item.title}</span></Crumbs>
    <article className="product-details">
      <div className="picture-col">
        <Cover item={item} />
        <div className="seller-box">
          {seller && <><Avatar index={seller.avatar} size={46} /><div className="seller-info"><strong>{seller.developer ? <MarketLink to="creator" className="official-author">{seller.name}<CreatorBadge /></MarketLink> : seller.name}</strong><span><Rating rating={seller.rating} />Продаж: {seller.sales}</span></div></>}
          {own ? <MarketLink className="text-action" to="listings">Мои объявления</MarketLink> : <MarketLink className="btn secondary" to="chats" value={item.seller}><MessageCircleMore size={18} />Написать</MarketLink>}
        </div>
      </div>
      <div className="detail-main">
        <MarketLink className="detail-cat" to={mode ? "mode" : "category"} value={mode || item.category}><AppIcon id={item.category} size={30} />{categoryName(item.category)}{item.mode && ` · ${item.mode}`}<ChevronRight size={15} /></MarketLink>
        <h1>{item.title}</h1>
        <div className="pills"><span>{item.kind}</span><span className="instant"><Zap size={14} fill="currentColor" />Автовыдача</span></div>
        {currency && item.currencyAmount && <div className="item-rate"><strong>{currencyLabel(item)}</strong><span>{rateText(currency, item.price / item.currencyAmount)}</span></div>}
        <p className="description">{item.description}</p>
        <EscrowLink />
        <div className="order-cost"><b>{money(item.price)}</b></div>
        <div className="buy-row">
          {own ? <button className="btn secondary lg" disabled={pending || item.state === "sold" || item.state === "reserved" || item.state === "returned"} onClick={async () => {
            if (await send({ action: "publish", product: item.id, publish: !active })) notify(active ? "Товар снят с продажи" : "Товар снова в продаже");
          }}>{item.state === "sold" ? "Продано" : item.state === "returned" ? "Возврат" : item.state === "reserved" ? "Сделка в процессе" : active ? "Снять с продажи" : "Вернуть в продажу"}</button> : <>
            <button className="btn primary lg" onClick={() => show({ type: "checkout", product: item.id, quantity: 1 })}>Купить</button>
            <Favorite id={item.id} />
          </>}
        </div>
        <div className="details-hint"><ShieldCheck size={21} /><span>{own ? "После передачи подтвердите её в «Заказах» → «Продажи»." : "Проверьте товар в заказе, прежде чем подтвердить получение. Если что-то не так, откройте спор."}</span></div>
      </div>
    </article>
    {!!more.length && <section className="related"><div className="section-bar"><h2>Другие предложения</h2><MarketLink to="category" value={item.category} className="view-link">Все<ChevronRight size={17} /></MarketLink></div><ProductGrid items={more} /></section>}
    <MarketLink to="category" value={item.category} className="btn secondary wide-more"><Store size={18} />К предложениям {categoryName(item.category)}</MarketLink>
  </>;
}
