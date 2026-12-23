// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tạo file, mèo mun ngồi trên trăng khuyết, bốn tư thế

import { cn } from '@/lib/utils';

export type CatPose = 'normal' | 'sleepy' | 'happy' | 'confused';

const RIM = 'fill-cat stroke-cat-rim [stroke-width:1.5] [stroke-linejoin:round]';
/** Thin lines on the black fur: they must be light in both themes. */
const DETAIL = 'fill-none stroke-[#A3978A] [stroke-width:1.2] [stroke-linecap:round]';
const EYE_LINE = 'fill-none stroke-accent [stroke-width:2.2] [stroke-linecap:round] [stroke-linejoin:round]';
const MARK = 'fill-none stroke-ink-muted [stroke-width:2.4] [stroke-linecap:round] [stroke-linejoin:round]';
const ORIGIN = '[transform-box:fill-box]';

const HEAD =
  'M-18-40C-18-47-17-58-15.500-61.500C-11-60-7-57-5-54.500C-2-55.300 2-55.300 5-54.500C7-57 11-60 15.500-61.500C17-58 18-47 18-40C18-30 10-25.500 0-25.500C-10-25.500-18-30-18-40Z';
/** The left ear hangs down. */
const HEAD_FLOPPY_EAR =
  'M-18-40C-18-44-17.500-47-16-49.500C-20-50-23.500-48-26-44.500C-26-52-19-57.500-9-54.500C-4-55.500 2-55.300 5-54.500C7-57 11-60 15.500-61.500C17-58 18-47 18-40C18-30 10-25.500 0-25.500C-10-25.500-18-30-18-40Z';

/** A round tail drawn twice: the wider line underneath becomes its rim. */
function Tail({ d }: { d: string }) {
  return (
    <>
      <path d={d} className="fill-none stroke-cat-rim [stroke-linecap:round] [stroke-width:8]" />
      <path d={d} className="fill-none stroke-cat [stroke-linecap:round] [stroke-width:5]" />
    </>
  );
}

function OpenEye({ x, size = 1 }: { x: number; size?: number }) {
  return (
    <g className={cn(ORIGIN, 'origin-center motion-safe:animate-blink')}>
      <ellipse cx={x} cy={-41} rx={4.6 * size} ry={5 * size} className="fill-accent" />
      <ellipse cx={x} cy={-41} rx={1.5 * size} ry={4 * size} className="fill-cat" />
    </g>
  );
}

function Muzzle({ smiling = false }: { smiling?: boolean }) {
  return (
    <g className={DETAIL}>
      <path d={smiling ? 'M-4.500-33.500C-3.500-30.500-.5-30.500 0-33.500C.5-30.500 3.500-30.500 4.500-33.500' : 'M-2.500-32.500C-1.500-31.500-.5-31.500 0-33C.5-31.500 1.500-31.500 2.500-32.500'} />
      <path d="M-12-35L-21-36.500M-12-32.500L-20-31M12-35L21-36.500M12-32.500L20-31" />
      <path d="M-1.300-35.500H1.300L0-34.200Z" className="fill-[#A3978A]" />
    </g>
  );
}

function SittingCat({ pose }: { pose: 'normal' | 'happy' | 'confused' }) {
  return (
    <>
      <Tail d={pose === 'happy' ? 'M13-4C27-4 24-20 30-29C32-32 36-31 36-28' : 'M13-3C27-1 32-12 27-20'} />
      <g className={cn(ORIGIN, 'origin-bottom motion-safe:animate-breathe')}>
        <path d="M-17 0C-22-14-14-32 0-32C14-32 22-14 17 0C10 1.500-10 1.500-17 0Z" className={RIM} />
        <path d="M0-1V-9M-8 0V-4M8 0V-4" className={DETAIL} />
      </g>
      <g transform={pose === 'confused' ? 'rotate(12 0 -28)' : undefined}>
        <path d={pose === 'confused' ? HEAD_FLOPPY_EAR : HEAD} className={RIM} />
        {pose === 'happy' ? (
          <path d="M-12-39.500L-8-44L-4-39.500M4-39.500L8-44L12-39.500" className={EYE_LINE} />
        ) : (
          <>
            <OpenEye x={-8} />
            <OpenEye x={8} size={pose === 'confused' ? 0.7 : 1} />
          </>
        )}
        <Muzzle smiling={pose === 'happy'} />
      </g>
      {pose === 'confused' && (
        <g className={MARK}>
          <path d="M26-64C26-71 37-71 37-64C37-59 31.500-59.500 31.500-54" />
          <path d="M31.500-48.500V-48.400" />
        </g>
      )}
    </>
  );
}

function SleepingCat() {
  return (
    <>
      <g className={cn(ORIGIN, 'origin-bottom motion-safe:animate-breathe')}>
        <path d="M-20 0C-24-18-6-27 8-26C25-25 32-10 26 0C14 2-10 2-20 0Z" className={RIM} />
      </g>
      <Tail d="M27-9C33-1 22 1 8-1" />
      <g transform="translate(-14 24) rotate(-6)">
        <path d={HEAD} transform="translate(0 -5) scale(.82)" className={RIM} />
        <path d="M-10-38C-8.500-35.500-5-35.500-3.500-38M3.500-38C5-35.500 8.500-35.500 10-38" className={EYE_LINE} />
        <path d="M-2-33C-1.200-32-.4-32 0-33.200C.4-32 1.200-32 2-33" className={DETAIL} />
      </g>
      <path d="M12-38H19L12-30H19M23-54H32L23-44H32" className={MARK} />
    </>
  );
}

/** The black cat on its crescent moon. Decoration only: the text next to it must say everything. */
export function Cat({ pose = 'normal', className }: { pose?: CatPose; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" className={cn('h-28 w-28', className)}>
      <path d="M56.200 6.100A54 54 0 1 0 112.800 71.500A45 45 0 1 1 56.200 6.100Z" className="fill-accent" />
      <g transform="translate(72 93)">{pose === 'sleepy' ? <SleepingCat /> : <SittingCat pose={pose} />}</g>
    </svg>
  );
}
