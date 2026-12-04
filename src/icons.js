import arrowRight from 'lucide-static/icons/arrow-right.svg?raw';
import arrowRightLeft from 'lucide-static/icons/arrow-right-left.svg?raw';
import arrowUpRight from 'lucide-static/icons/arrow-up-right.svg?raw';
import bookOpen from 'lucide-static/icons/book-open.svg?raw';
import castle from 'lucide-static/icons/castle.svg?raw';
import check from 'lucide-static/icons/check.svg?raw';
import chevronLeft from 'lucide-static/icons/chevron-left.svg?raw';
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw';
import church from 'lucide-static/icons/church.svg?raw';
import clock3 from 'lucide-static/icons/clock-3.svg?raw';
import cloudRain from 'lucide-static/icons/cloud-rain.svg?raw';
import coins from 'lucide-static/icons/coins.svg?raw';
import crown from 'lucide-static/icons/crown.svg?raw';
import eye from 'lucide-static/icons/eye.svg?raw';
import handCoins from 'lucide-static/icons/hand-coins.svg?raw';
import landmark from 'lucide-static/icons/landmark.svg?raw';
import layers from 'lucide-static/icons/layers.svg?raw';
import minus from 'lucide-static/icons/minus.svg?raw';
import mountain from 'lucide-static/icons/mountain.svg?raw';
import pause from 'lucide-static/icons/pause.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
import route from 'lucide-static/icons/route.svg?raw';
import scale from 'lucide-static/icons/scale.svg?raw';
import scrollText from 'lucide-static/icons/scroll-text.svg?raw';
import settings from 'lucide-static/icons/settings.svg?raw';
import shield from 'lucide-static/icons/shield.svg?raw';
import skipForward from 'lucide-static/icons/skip-forward.svg?raw';
import snowflake from 'lucide-static/icons/snowflake.svg?raw';
import sprout from 'lucide-static/icons/sprout.svg?raw';
import store from 'lucide-static/icons/store.svg?raw';
import sun from 'lucide-static/icons/sun.svg?raw';
import trees from 'lucide-static/icons/trees.svg?raw';
import usersRound from 'lucide-static/icons/users-round.svg?raw';
import waves from 'lucide-static/icons/waves.svg?raw';
import wheat from 'lucide-static/icons/wheat.svg?raw';
import wrench from 'lucide-static/icons/wrench.svg?raw';

const icons = {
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
