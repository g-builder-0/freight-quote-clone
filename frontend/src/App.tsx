import { Outlet, Route, Routes } from "react-router";
import BillOfLadingPage from "./pages/BillOfLadingPage";
import BookingConfirmedPage from "./pages/BookingConfirmedPage";
import BookingPage from "./pages/BookingPage";
import LabelsPage from "./pages/LabelsPage";
import QuoteFormLayout from "./pages/QuoteFormLayout";
import QuoteFormPage1 from "./pages/QuoteFormPage1";
import QuoteFormPage2 from "./pages/QuoteFormPage2";
import QuotesPage from "./pages/QuotesPage";

// The site header and page width. The two print pages sit outside it, so they print without it.
function SiteFrame() {
  return (
    <>
      <header className="site-header">Freight Quote Clone</header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<SiteFrame />}>
        <Route element={<QuoteFormLayout />}>
          <Route index element={<QuoteFormPage1 />} />
          <Route path="items" element={<QuoteFormPage2 />} />
          <Route path="requests/:id/quotes" element={<QuotesPage />} />
          <Route path="quotes/:id/book" element={<BookingPage />} />
          <Route path="bookings/:id" element={<BookingConfirmedPage />} />
        </Route>
      </Route>
      <Route path="bookings/:id/bill-of-lading" element={<BillOfLadingPage />} />
      <Route path="bookings/:id/labels" element={<LabelsPage />} />
    </Routes>
  );
}
