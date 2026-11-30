import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

// A Code 128 barcode (SVG) drawn from exactly the string it is given. The string is not printed
// here; the label prints it under the bars.
export default function Barcode({ value }: { value: string }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!svg.current) return;
    try {
      JsBarcode(svg.current, value, {
        format: "CODE128",
        displayValue: false,
        width: 2,
        height: 60,
        margin: 0,
      });
    } catch {
      // A string the format cannot hold leaves the bars empty; the string below stays readable.
    }
  }, [value]);
  return <svg ref={svg} className="barcode" role="img" aria-label={`Barcode ${value}`} />;
}
