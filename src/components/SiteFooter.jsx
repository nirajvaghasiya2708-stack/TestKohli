import React from 'react';
import { Link } from '../lib/router.jsx';

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-row">
        <p>© {new Date().getFullYear()} frenchwithkohli.com</p>
        <nav aria-label="Footer" className="footer-links">
          <Link to="/#programs">Courses</Link>
          <Link to="/consultation">1:1 consultation</Link>
          <Link to="/login">Student login</Link>
          <Link to="/#contact">Contact</Link>
        </nav>
      </div>
    </footer>
  );
}
