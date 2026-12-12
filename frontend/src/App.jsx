import { Toaster } from 'react-hot-toast';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthProvider';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminFlightsPage } from './pages/AdminFlightsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { BookingConfirmationPage } from './pages/BookingConfirmationPage';
import { DashboardPage } from './pages/DashboardPage';
import { FlightDetailPage } from './pages/FlightDetailPage';
import { FlightsPage } from './pages/FlightsPage';
import { LoginPage } from './pages/LoginPage';
import { MyTripsPage } from './pages/MyTripsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';
import { TicketPage } from './pages/TicketPage';
import { AdminRoute } from './routes/AdminRoute';
import { GuestRoute } from './routes/GuestRoute';
import { ProtectedRoute } from './routes/ProtectedRoute';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="flex min-h-screen flex-col">
          <Navbar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />

              <Route element={<GuestRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/flights" element={<FlightsPage />} />
                <Route path="/flights/:id" element={<FlightDetailPage />} />
                <Route path="/booking/confirmation/:id" element={<BookingConfirmationPage />} />
                <Route path="/booking/:id/ticket" element={<TicketPage />} />
                <Route path="/my-trips" element={<MyTripsPage />} />
              </Route>

              <Route element={<AdminRoute />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/users" element={<AdminUsersPage />} />
                <Route path="/admin/flights" element={<AdminFlightsPage />} />
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
        </div>
        <div className="print:hidden">
          <Toaster position="bottom-right" toastOptions={{ duration: 3000 }} />
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
