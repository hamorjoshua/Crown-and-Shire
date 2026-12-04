import cart from './art/devices/cart.svg?raw';
import arrowRight from 'lucide-static/icons/arrow-right.svg?raw';
import arrowRightLeft from 'lucide-static/icons/arrow-right-left.svg?raw';
import arrowUpRight from 'lucide-static/icons/arrow-up-right.svg?raw';
import bookOpen from './art/devices/book-open.svg?raw';
import castle from './art/devices/castle.svg?raw';
import check from 'lucide-static/icons/check.svg?raw';
import chevronLeft from 'lucide-static/icons/chevron-left.svg?raw';
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw';
import church from './art/devices/church.svg?raw';
import clock3 from 'lucide-static/icons/clock-3.svg?raw';
import cloudRain from 'lucide-static/icons/cloud-rain.svg?raw';
import coins from './art/devices/coins.svg?raw';
import crown from './art/devices/crown.svg?raw';
import eye from 'lucide-static/icons/eye.svg?raw';
import handCoins from './art/devices/hand-coins.svg?raw';
import landmark from './art/devices/landmark.svg?raw';
import layers from 'lucide-static/icons/layers.svg?raw';
import minus from './art/devices/minus.svg?raw';
import mountain from './art/devices/mountain.svg?raw';
import pause from 'lucide-static/icons/pause.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
import route from './art/devices/route.svg?raw';
import scale from './art/devices/scale.svg?raw';
import scrollText from './art/devices/scroll-text.svg?raw';
import settings from 'lucide-static/icons/settings.svg?raw';
import shield from './art/devices/shield.svg?raw';
import skipForward from 'lucide-static/icons/skip-forward.svg?raw';
import snowflake from 'lucide-static/icons/snowflake.svg?raw';
import sprout from 'lucide-static/icons/sprout.svg?raw';
import store from './art/devices/store.svg?raw';
import sun from 'lucide-static/icons/sun.svg?raw';
import trees from './art/devices/trees.svg?raw';
import usersRound from 'lucide-static/icons/users-round.svg?raw';
import waves from './art/devices/waves.svg?raw';
import wheat from './art/devices/wheat.svg?raw';
import wrench from './art/devices/wrench.svg?raw';

const icons = {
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
  'sprout': sprout,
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
