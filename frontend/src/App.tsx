import { Route, Routes } from "react-router";
import BookingConfirmedPlaceholder from "./pages/BookingConfirmedPlaceholder";
import BookingPage from "./pages/BookingPage";
import QuoteFormLayout from "./pages/QuoteFormLayout";
import QuoteFormPage1 from "./pages/QuoteFormPage1";
import QuoteFormPage2 from "./pages/QuoteFormPage2";
import QuotesPage from "./pages/QuotesPage";

export default function App() {
  return (
    <>
      <header className="site-header">Freight Quote Clone</header>
      <main className="page">
        <Routes>
          <Route element={<QuoteFormLayout />}>
            <Route index element={<QuoteFormPage1 />} />
            <Route path="items" element={<QuoteFormPage2 />} />
            <Route path="requests/:id/quotes" element={<QuotesPage />} />
            <Route path="quotes/:id/book" element={<BookingPage />} />
          </Route>
          <Route path="bookings/:id" element={<BookingConfirmedPlaceholder />} />
        </Routes>
      </main>
    </>
  );
}
