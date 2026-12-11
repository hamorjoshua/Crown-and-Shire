import possibleShipment from './art/devices/possible-shipment.svg?raw';
import roadClosed from './art/devices/road-closed.svg?raw';
import seasonalSprout from 'lucide-static/icons/sprout.svg?raw';
import seasonalSun from 'lucide-static/icons/sun.svg?raw';
import seasonalWheat from './art/calendar/wheat.svg?raw';
import seasonalSnowflake from 'lucide-static/icons/snowflake.svg?raw';
import cart from './art/devices/cart.svg?raw';
import arrowRight from './art/devices/arrow-right.svg?raw';
import arrowRightLeft from './art/devices/arrow-right-left.svg?raw';
import arrowUpRight from './art/devices/arrow-up-right.svg?raw';
import bookOpen from './art/devices/book-open.svg?raw';
import castle from './art/devices/castle.svg?raw';
import check from './art/devices/check.svg?raw';
import chevronLeft from './art/devices/chevron-left.svg?raw';
import chevronRight from './art/devices/chevron-right.svg?raw';
import church from './art/devices/church.svg?raw';
import clock3 from './art/devices/clock-3.svg?raw';
import cloudRain from './art/devices/cloud-rain.svg?raw';
import coins from './art/devices/coins.svg?raw';
import crown from './art/devices/crown.svg?raw';
import eye from './art/devices/eye.svg?raw';
import handCoins from './art/devices/hand-coins.svg?raw';
import landmark from './art/devices/landmark.svg?raw';
import layers from './art/devices/layers.svg?raw';
import minus from './art/devices/minus.svg?raw';
import mountain from './art/devices/mountain.svg?raw';
import pause from './art/devices/pause.svg?raw';
import play from './art/devices/play.svg?raw';
import route from './art/devices/route.svg?raw';
import scale from './art/devices/scale.svg?raw';
import scrollText from './art/devices/scroll-text.svg?raw';
import settings from './art/devices/settings.svg?raw';
import shield from './art/devices/shield.svg?raw';
import skipForward from './art/devices/skip-forward.svg?raw';
import snowflake from './art/devices/snowflake.svg?raw';
import store from './art/devices/store.svg?raw';
import sun from './art/devices/sun.svg?raw';
import trees from './art/devices/trees.svg?raw';
import usersRound from './art/devices/users-round.svg?raw';
import waves from './art/devices/waves.svg?raw';
import wheat from './art/devices/wheat.svg?raw';
import wrench from './art/devices/wrench.svg?raw';

const icons = {
  'possible-shipment': possibleShipment,
  'road-closed': roadClosed,
  'season-sprout': seasonalSprout,
  'season-sun': seasonalSun,
  'season-wheat': seasonalWheat,
  'season-snowflake': seasonalSnowflake,
  cart,
  'arrow-right': arrowRight,
  'arrow-right-left': arrowRightLeft,
  'arrow-up-right': arrowUpRight,
  'book-open': bookOpen,
  'castle': castle,
  'check': check,
  'chevron-left': chevronLeft,
  'chevron-right': chevronRight,
  'church': church,
  'clock-3': clock3,
  'cloud-rain': cloudRain,
  'coins': coins,
  'crown': crown,
  'eye': eye,
  'hand-coins': handCoins,
  'landmark': landmark,
  'layers': layers,
  'minus': minus,
  'mountain': mountain,
  'pause': pause,
  'play': play,
  'route': route,
  'scale': scale,
  'scroll-text': scrollText,
  'shield': shield,
  'settings': settings,
  'skip-forward': skipForward,
  'snowflake': snowflake,
  'store': store,
  'sun': sun,
  'trees': trees,
  'users-round': usersRound,
  'waves': waves,
  'wheat': wheat,
  'wrench': wrench,
};

export function icon(name) {
  return icons[name].replace('<svg', '<svg aria-hidden="true" focusable="false"');
}
