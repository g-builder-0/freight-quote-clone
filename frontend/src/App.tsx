import { Route, Routes } from "react-router";
import QuoteFormLayout from "./pages/QuoteFormLayout";
import QuoteFormPage1 from "./pages/QuoteFormPage1";
import QuoteFormPage2 from "./pages/QuoteFormPage2";
import QuotesPlaceholder from "./pages/QuotesPlaceholder";

export default function App() {
  return (
    <>
      <header className="site-header">Freight Quote Clone</header>
      <main className="page">
        <Routes>
          <Route element={<QuoteFormLayout />}>
            <Route index element={<QuoteFormPage1 />} />
            <Route path="items" element={<QuoteFormPage2 />} />
          </Route>
          <Route path="requests/:id/quotes" element={<QuotesPlaceholder />} />
        </Routes>
      </main>
    </>
  );
}
