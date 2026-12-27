import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useBoardMomentaryTool } from "./useBoardMomentaryTool";

function Harness({ readOnly }: { readonly readOnly: boolean }) {
  const tool = useBoardMomentaryTool("drawing.pen", false, readOnly);
  return (
    <>
      <input aria-label="Текст задачи" />
      <iframe title="HTML-виджет" />
      <output data-testid="active-tool">{tool}</output>
    </>
  );
}

afterEach(cleanup);

describe("useBoardMomentaryTool", () => {
  it("ignores editing targets and restores pan on key release", () => {
    render(<Harness readOnly={false} />);
    fireEvent.keyDown(screen.getByRole("textbox"), { code: "Space" });
    expect(screen.getByTestId("active-tool")).toHaveTextContent("drawing.pen");
    fireEvent.keyDown(window, { code: "Space" });
    expect(screen.getByTestId("active-tool")).toHaveTextContent(
      "navigation.pan",
    );
    fireEvent.keyUp(window, { code: "Space" });
    expect(screen.getByTestId("active-tool")).toHaveTextContent("drawing.pen");
  });

  it("releases a temporary tool when iframe focus takes away keyup", async () => {
    render(<Harness readOnly={false} />);
    fireEvent.keyDown(window, { code: "Space" });
    expect(screen.getByTestId("active-tool")).toHaveTextContent(
      "navigation.pan",
    );
    screen.getByTitle("HTML-виджет").focus();
    await waitFor(() => {
      expect(screen.getByTestId("active-tool")).toHaveTextContent(
        "drawing.pen",
      );
    });
    screen.getByRole("textbox").focus();
    fireEvent.keyDown(window, { code: "KeyX", shiftKey: true });
    expect(screen.getByTestId("active-tool")).toHaveTextContent(
      "editing.eraser",
    );
    screen.getByTitle("HTML-виджет").focus();
    await waitFor(() => {
      expect(screen.getByTestId("active-tool")).toHaveTextContent(
        "drawing.pen",
      );
    });
  });

  it("blocks erasing for guests and revokes a transient eraser when rights change", () => {
    const { rerender } = render(<Harness readOnly />);
    fireEvent.keyDown(window, { code: "KeyX", shiftKey: true });
    expect(screen.getByTestId("active-tool")).toHaveTextContent("drawing.pen");

    rerender(<Harness readOnly={false} />);
    fireEvent.keyDown(window, { code: "KeyX", shiftKey: true });
    expect(screen.getByTestId("active-tool")).toHaveTextContent(
      "editing.eraser",
    );

    rerender(<Harness readOnly />);
    expect(screen.getByTestId("active-tool")).toHaveTextContent("drawing.pen");
  });
});
