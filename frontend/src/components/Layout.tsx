import { Link, NavLink, Outlet } from "react-router";

const NAV_ITEMS = [
  // `end` keeps "Portfolio" from matching every path, since all of them start with "/".
  { to: "/", label: "Portfolio", end: true },
  { to: "/sales", label: "Sales", end: false },
  { to: "/settings", label: "Settings", end: false },
];

/** Page frame from the mockup header: "My lots" on the left, navigation on the right. */
export function Layout() {
  return (
    <>
      <header className="app-header">
        <Link to="/" className="brand">
          My lots
        </Link>
        <nav aria-label="Main">
          {NAV_ITEMS.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end}>
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </>
  );
}
