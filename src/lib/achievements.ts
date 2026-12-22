export const achievementList = [
  { id: "profile", name: "На связи", description: "Подтвердите почту или номер телефона.", art: "mail" },
  { id: "first", name: "Первый лот", description: "Опубликуйте своё первое объявление.", art: "box" },
  { id: "roblox", name: "Мир Roblox", description: "Добавьте товар для конкретного режима Roblox.", art: "game" },
  { id: "saved", name: "Коллекционер", description: "Добавьте три товара или категории в избранное.", art: "heart" },
  { id: "sale", name: "Первая продажа", description: "Продайте один товар на площадке.", art: "award" },
  { id: "buy", name: "За покупками", description: "Купите товар у другого пользователя.", art: "bag" },
  { id: "rated", name: "Знак качества", description: "Получите пять звёзд за продажу.", art: "star" },
  { id: "shop", name: "Своя витрина", description: "Опубликуйте пять разных объявлений.", art: "store" },
] as const;
export type Achievement = typeof achievementList[number]["id"];
