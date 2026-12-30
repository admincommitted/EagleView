/** The coloured pictures of the menus, cut from assets/images/icons-sheet.png. */
export const APP_ICONS = {
  laptop: require('@/assets/images/icons/laptop.png'),
  assets: require('@/assets/images/icons/assets.png'),
  box: require('@/assets/images/icons/box.png'),
  shop: require('@/assets/images/icons/shop.png'),
  tags: require('@/assets/images/icons/tags.png'),
  settings: require('@/assets/images/icons/settings.png'),
  stockIn: require('@/assets/images/icons/stock-in.png'),
  people: require('@/assets/images/icons/people.png'),
  repair: require('@/assets/images/icons/repair.png'),
  contract: require('@/assets/images/icons/contract.png'),
  calendar: require('@/assets/images/icons/calendar.png'),
  history: require('@/assets/images/icons/history.png'),
  receipt: require('@/assets/images/icons/receipt.png'),
  ledger: require('@/assets/images/icons/ledger.png'),
  chart: require('@/assets/images/icons/chart.png'),
  mail: require('@/assets/images/icons/mail.png'),
  issue: require('@/assets/images/icons/issue.png'),
  truck: require('@/assets/images/icons/truck.png'),
  count: require('@/assets/images/icons/count.png'),
  helpDesk: require('@/assets/images/icons/help-desk.png'),
};

export type AppIconName = keyof typeof APP_ICONS;
