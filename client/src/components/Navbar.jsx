import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { BrandLogo } from './BrandLogo.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { totalItems } = useCart();
  const {
    searchQuery,
    setSearchQuery,
    activeDrawer,
    openCartDrawer,
    openUploadRxDrawer,
  } = useStore();

  const navigate = useNavigate();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (userRef.current && !userRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  if (!user) {
    return null;
  }

  const isStaff = ['pharmacist', 'admin'].includes(user.role);
  const isPatient = user.role === 'patient';

  function handleSearchChange(value) {
    setSearchQuery(value);
    if (location.pathname !== '/') {
      navigate('/');
    }
  }

  function handleLogout() {
    setUserMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#DCE4DE] bg-white/95 backdrop-blur-md print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left: MedCare Logo + Staff Queue pill when applicable */}
        <div className="flex items-center gap-3">
          <NavLink to="/" className="shrink-0">
            <BrandLogo variant="dark" showStoreName />
          </NavLink>

          {isStaff && (
            <NavLink
              to="/pharmacist"
              className={({ isActive }) =>
                `inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  isActive || location.pathname === '/pharmacist-queue'
                    ? 'bg-[#1B4332] text-white'
                    : 'bg-[#E3EDE6] text-[#1B4332] hover:bg-[#D4E4D9]'
                }`
              }
            >
              <span className="sm:hidden">Counter</span>
              <span className="hidden sm:inline">Staff Counter</span>
            </NavLink>
          )}
        </div>

        {/* Center: Clean Search Bar (Brand, Active Salt, Category) */}
        <div className="order-3 w-full md:order-2 md:max-w-md lg:max-w-lg md:flex-1">
          <div className="relative flex items-center">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="pointer-events-none absolute left-4 h-4 w-4 text-[#5D6B63]"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search brand, active salt, or category..."
              aria-label="Search medicines by brand, active salt, or category"
              className="w-full rounded-full border border-[#DDE4DF] bg-[#F7F8F5] py-2.5 pl-10 pr-4 text-sm text-[#141A17] placeholder:text-[#718077] transition-colors focus:border-[#1B4332] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Right: Upload Rx Drawer Trigger, Cart Drawer Trigger, Account Menu */}
        <div className="order-2 flex items-center gap-2.5 sm:gap-3 md:order-3">
          {isPatient && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={openUploadRxDrawer}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#234E3A] sm:text-sm"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  d="M12 16V4m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Upload Rx</span>
            </motion.button>
          )}

          {isPatient && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={openCartDrawer}
              aria-label={`Cart with ${totalItems} items`}
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                activeDrawer === 'cart' || location.pathname === '/cart'
                  ? 'border-[#1B4332] bg-[#E3EDE6] text-[#1B4332]'
                  : 'border-[#DDE4DF] bg-[#F7F8F5] text-[#141A17] hover:bg-[#E3EDE6] hover:text-[#1B4332]'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path
                  d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .78h8.9a1 1 0 0 0 .97-.76L20 8H7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="10" cy="19.5" r="1.25" fill="currentColor" />
                <circle cx="17" cy="19.5" r="1.25" fill="currentColor" />
              </svg>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={totalItems}
                  initial={{ scale: 0.65, opacity: 0.7 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.65, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                  className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-[#1B4332] px-1 text-[11px] font-bold text-white ring-2 ring-white"
                >
                  {totalItems}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          )}

          <div className="relative" ref={userRef}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setUserMenuOpen((v) => !v)}
              aria-label="Open account menu"
              className="flex items-center gap-2 rounded-full border border-[#DDE4DF] bg-[#F7F8F5] p-1 transition-colors hover:border-[#1B4332]/40 hover:bg-[#E3EDE6]/60 sm:py-1 sm:pl-1.5 sm:pr-3"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1B4332] text-xs font-bold text-white">
                {(user.name || 'M').charAt(0).toUpperCase()}
              </span>
              <span className="hidden text-xs font-semibold text-[#141A17] sm:inline">
                {user.name.split(' ')[0]}
              </span>
            </motion.button>

            <AnimatePresence>
              {userMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#DFE6E1] bg-white p-2 shadow-lg"
                >
                  <div className="border-b border-[#EDF1EE] px-3 py-2">
                    <p className="text-xs font-bold text-[#141A17]">{user.name}</p>
                    <p className="text-[11px] capitalize text-[#5D6B63]">
                      {user.role} • {user.email}
                    </p>
                  </div>
                  <div className="mt-1 space-y-1 text-xs">
                    <Link
                      to="/"
                      onClick={() => setUserMenuOpen(false)}
                      className="block rounded-xl px-3 py-2 font-medium text-[#141A17] hover:bg-[#E3EDE6]"
                    >
                      Storefront
                    </Link>
                    {isPatient && (
                      <>
                        <Link
                          to="/account"
                          onClick={() => setUserMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 font-medium text-[#141A17] hover:bg-[#E3EDE6]"
                        >
                          My Health Account
                        </Link>
                        <Link
                          to="/account?tab=orders"
                          onClick={() => setUserMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 font-medium text-[#141A17] hover:bg-[#E3EDE6]"
                        >
                          Order History &amp; GST Bills
                        </Link>
                      </>
                    )}
                    {isStaff && (
                      <Link
                        to="/pharmacist"
                        onClick={() => setUserMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 font-medium text-[#141A17] hover:bg-[#E3EDE6]"
                      >
                        Staff Counter
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full rounded-xl px-3 py-2 text-left font-semibold text-[#9E2A2B] hover:bg-[#FDECEC]"
                    >
                      Sign Out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
