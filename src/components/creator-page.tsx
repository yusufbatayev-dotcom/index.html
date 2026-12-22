import { ArrowUpRight, ChevronRight, MessageCircleMore, PencilLine, ShoppingBag, Store, Trophy } from "lucide-react";
import { officialProfile } from "@/lib/creator";
import { manager } from "@/lib/telegram";
import { MarketLink, useMarket } from "./market-context";
import { Avatar, Crumbs, Rating } from "./shared";
import { CreatorBadge } from "./creator-badge";
import { ManagerLink, TelegramIcon } from "./contact";
import { ProductGrid } from "./offers";

export function CreatorPage() {
  const { data: { creator, me }, products, show } = useMarket();
  const ownPage = me.developer;
  const linked = creator.id !== officialProfile.id;
  const posts = products.filter((item) => item.seller === creator.id);
  return <>
    <Crumbs><span>Профиль создателя</span></Crumbs>
    <section className="creator-hero" aria-label="Официальный профиль Lootix">
      <div className="creator-decoration" aria-hidden="true"><i /><i /><i /></div>
      <div className="creator-details">
        <div className="creator-portrait"><Avatar index={creator.avatar} size={116} /></div>
        <div className="creator-description">
          <h1>{creator.name}<CreatorBadge /></h1>
          <p>Основатель маркетплейса Lootix</p>
          <ManagerLink className="public-handle"><TelegramIcon size={16} />{manager}<ArrowUpRight size={15} /></ManagerLink>
        </div>
      </div>
      <div className="creator-actions">
        {ownPage ? <>
          <button className="btn primary" onClick={() => show({ type: "profile" })}><PencilLine size={17} />Мой профиль</button>
          <button className="btn secondary" onClick={() => show({ type: "achievements" })}><Trophy size={18} />Достижения</button>
        </> : <>
          <ManagerLink className="btn telegram-btn"><TelegramIcon size={20} />Написать в Telegram</ManagerLink>
          <MarketLink className="btn secondary" to="chats" value={linked ? creator.id : "support"}><MessageCircleMore size={18} />{linked ? "Написать на сайте" : "Чат поддержки"}</MarketLink>
        </>}
      </div>
    </section>
    <section className="creator-offers">
      <div className="section-bar">
        <h2><ShoppingBag className="title-icon" size={22} />{ownPage ? "Мои объявления" : "Объявления"}<span className="category-count">{posts.length}</span></h2>
        {creator.rating !== null && <Rating rating={creator.rating} />}
        {ownPage && <MarketLink className="view-link" to="listings">Управление<ChevronRight size={17} /></MarketLink>}
      </div>
      {posts.length ? <ProductGrid items={posts} /> : <div className="creator-empty">
        <span><Store size={24} /></span>
        <div><h3>{ownPage ? "У вас пока нет активных объявлений" : "Активных объявлений пока нет"}</h3>
          <p>{ownPage ? "Опубликуйте товар, и он появится здесь и на главной." : "Посмотреть предложения других продавцов можно в каталоге."}</p>
        </div>
        {ownPage ? <button className="btn primary" onClick={() => show({ type: "sell" })}>Добавить товар</button> : <MarketLink className="btn secondary" to="home">В каталог<ChevronRight size={16} /></MarketLink>}
      </div>}
    </section>
  </>;
}
