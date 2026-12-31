import { cn } from '@/lib/utils';
import { formatPosition } from '../route';
import usePlaceName from '../usePlaceName';

export const PlaceNameSkeleton = () => <span className="tw:inline-block tw:h-3 tw:w-32 tw:animate-pulse tw:rounded tw:bg-muted" aria-label="Looking for the name of the place" />;

/** The name of a place, else its latitude and longitude. */
export default function PlaceName({ place, className }) {
  const name = usePlaceName(place);
  if (name === undefined) return <PlaceNameSkeleton />;
  return <span className={cn('tw:min-w-0 tw:font-semibold tw:text-foreground', className)} title={name}>{name || formatPosition(place)}</span>;
}
