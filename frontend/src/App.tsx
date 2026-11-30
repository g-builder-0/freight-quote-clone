import { Route, Routes } from "react-router";
import LimitsPage from "./pages/LimitsPage";

export default function App() {
  return (
    <>
      <header className="site-header">Freight Quote Clone</header>
      <main className="page">
        <Routes>
          <Route path="/" element={<LimitsPage />} />
        </Routes>
      </main>
    </>
  );
}
