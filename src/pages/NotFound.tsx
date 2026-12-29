import { Link } from 'react-router-dom';
import { Riso } from '../components/Riso';

export default function NotFound() {
  return (
    <div className="empty sheet">
      <Riso as="h1">Page not found</Riso>
      <p>This page is not in the notebook. It may have been a mistyped link.</p>
      <Link className="btn btn--primary" to="/">
        Back to the overview
      </Link>
    </div>
  );
}
