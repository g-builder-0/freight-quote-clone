import { useNavigate } from "react-router";
import { generalMessages } from "../form/messages";
import { useForm } from "./formContext";

// Said once when the form was filled in from what the browser kept, with the way out: Start over
// blanks the form, removes the kept copy and goes back to the first page.
export default function DraftNotice() {
  const { restored, startBlank } = useForm();
  const navigate = useNavigate();
  if (!restored) return null;
  return (
    <p role="status" className="notice draft-notice">
      {generalMessages.draftKept}{" "}
      <button
        type="button"
        className="link-button"
        onClick={() => {
          startBlank();
          navigate("/");
        }}
      >
        {generalMessages.startOver}
      </button>
    </p>
  );
}
