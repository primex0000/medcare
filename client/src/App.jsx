import { BrowserRouter, Navigate, useLocation, useRoutes } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AuthProvider } from './context/AuthContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { StoreProvider, useStore } from './context/StoreContext.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import RxGateModal from './components/RxGateModal.jsx';
import CartToast from './components/CartToast.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import SlideOverDrawer from './components/SlideOverDrawer.jsx';
import Storefront from './pages/Storefront.jsx';
import Login from './pages/Login.jsx';
import Account from './pages/Account.jsx';
import Cart from './pages/Cart.jsx';
import UploadPrescription from './pages/UploadPrescription.jsx';
import OrderTracking from './pages/OrderTracking.jsx';
import PharmacistQueue from './pages/PharmacistQueue.jsx';

function AnimatedRoutes() {
  const location = useLocation();
  const element = useRoutes(
    [
      { path: '/login', element: <Login /> },
      {
        path: '/',
        element: (
          <ProtectedRoute allowedRoles={['patient', 'pharmacist', 'admin']}>
            <Storefront />
          </ProtectedRoute>
        ),
      },
      {
        path: '/account',
        element: (
          <ProtectedRoute allowedRoles={['patient']}>
            <Account />
          </ProtectedRoute>
        ),
      },
      {
        path: '/upload-prescription',
        element: (
          <ProtectedRoute allowedRoles={['patient']}>
            <UploadPrescription />
          </ProtectedRoute>
        ),
      },
      {
        path: '/cart',
        element: (
          <ProtectedRoute allowedRoles={['patient', 'pharmacist', 'admin']}>
            <Cart />
          </ProtectedRoute>
        ),
      },
      {
        path: '/orders/:id',
        element: (
          <ProtectedRoute allowedRoles={['patient', 'pharmacist', 'admin']}>
            <OrderTracking />
          </ProtectedRoute>
        ),
      },
      {
        path: '/pharmacist-queue',
        element: (
          <ProtectedRoute allowedRoles={['pharmacist', 'admin']}>
            <PharmacistQueue />
          </ProtectedRoute>
        ),
      },
      {
        path: '/pharmacist',
        element: (
          <ProtectedRoute allowedRoles={['pharmacist', 'admin']}>
            <PharmacistQueue />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
    location
  );

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0.05, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        {element}
      </motion.div>
    </AnimatePresence>
  );
}

function GlobalDrawers() {
  const { activeDrawer, closeDrawer } = useStore();

  return (
    <>
      <SlideOverDrawer
        isOpen={activeDrawer === 'cart'}
        onClose={closeDrawer}
        title="Your Cart & Checkout"
        subtitle="MedCare Pharmacy • Fast Checkout"
      >
        <Cart inDrawer />
      </SlideOverDrawer>

      <SlideOverDrawer
        isOpen={activeDrawer === 'upload-rx'}
        onClose={closeDrawer}
        title="Upload Prescription"
        subtitle="MedCare Pharmacy • 5-Min Rx Verification"
      >
        <UploadPrescription inDrawer />
      </SlideOverDrawer>
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <StoreProvider>
          <CartProvider>
            <BrowserRouter>
              <div className="flex min-h-screen flex-col text-[#141A17]">
                <Navbar />
                <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
                  <AnimatedRoutes />
                </main>
                <Footer />
                <GlobalDrawers />
                <RxGateModal />
                <CartToast />
              </div>
            </BrowserRouter>
          </CartProvider>
        </StoreProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
