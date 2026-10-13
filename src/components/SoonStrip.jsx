import { Users } from 'lucide-react';
import { href } from '../lib/router.js';

export default function SoonStrip() {
  return (
    <div className="soon-strip">
      <Users className="icon" size={22} strokeWidth={2.75} aria-hidden="true" />
      <div className="soon-strip-text">
        <strong>Coming soon:</strong> see who's going where this weekend, and grab a seat in someone's car.
      </div>
      <a className="btn btn-ghost on-silver" href={href('/going')}>Take a look →</a>
    </div>
  );
}
