import { Outlet, Route, Routes } from "react-router";
import AccountBar from "./account/AccountBar";
import AccountProvider from "./account/AccountProvider";
import RequireAccount from "./account/RequireAccount";
import StepBar from "./components/StepBar";
import BillOfLadingPage from "./pages/BillOfLadingPage";
import BookingConfirmedPage from "./pages/BookingConfirmedPage";
import BookingPage from "./pages/BookingPage";
import ContactsPage from "./pages/ContactsPage";
import CreateAccountPage from "./pages/CreateAccountPage";
import LabelsPage from "./pages/LabelsPage";
import QuoteFormLayout from "./pages/QuoteFormLayout";
import QuoteFormPage1 from "./pages/QuoteFormPage1";
import QuoteFormPage2 from "./pages/QuoteFormPage2";
import QuotesPage from "./pages/QuotesPage";
import ShipmentsPage from "./pages/ShipmentsPage";
import SignInPage from "./pages/SignInPage";

// The site header and page width. The two print pages sit outside it, so they print without it.
function SiteFrame() {
  return (
    <>
      <header className="site-header">
        <svg className="logo" viewBox="0 0 34 34" aria-hidden="true" focusable="false">
          <rect x="1" y="1" width="32" height="32" rx="8" fill="#1b5faa" />
          <rect x="6" y="9" width="14" height="12" rx="1.5" fill="#ffffff" />
          <path d="M20 12h5l4 4v5h-9z" fill="#ddebfa" />
          <circle cx="11" cy="24" r="2.6" fill="#12284c" stroke="#ffffff" strokeWidth="1.4" />
          <circle cx="24" cy="24" r="2.6" fill="#12284c" stroke="#ffffff" strokeWidth="1.4" />
        </svg>
        Freight Quote Clone
        <AccountBar />
      </header>
      <StepBar />
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}

export default function App() {
  return (
    <AccountProvider>
      <Routes>
        <Route element={<SiteFrame />}>
          <Route path="sign-in" element={<SignInPage />} />
          <Route path="create-account" element={<CreateAccountPage />} />
          <Route element={<RequireAccount />}>
            <Route path="shipments" element={<ShipmentsPage />} />
            <Route path="contacts" element={<ContactsPage />} />
            <Route element={<QuoteFormLayout />}>
              <Route index element={<QuoteFormPage1 />} />
              <Route path="items" element={<QuoteFormPage2 />} />
              <Route path="requests/:id/quotes" element={<QuotesPage />} />
              <Route path="quotes/:id/book" element={<BookingPage />} />
              <Route path="bookings/:id" element={<BookingConfirmedPage />} />
            </Route>
          </Route>
        </Route>
        <Route element={<RequireAccount />}>
          <Route path="bookings/:id/bill-of-lading" element={<BillOfLadingPage />} />
          <Route path="bookings/:id/labels" element={<LabelsPage />} />
        </Route>
      </Routes>
    </AccountProvider>
  );
}
