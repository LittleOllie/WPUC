import { Link } from 'react-router-dom';

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="Little Ollie Founder HQ">
      <img className="wordmark-logo" src="/assets/brand/little-ollie-labs.png" alt="" />
      <span className="admin-brand">
        <strong>Founder HQ</strong>
      </span>
    </Link>
  );
}