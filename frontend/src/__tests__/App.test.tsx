import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import App from "../App";

describe("Chọn chế độ", () => {
  it("đường dẫn /ban-cham mở chế độ Bàn chấm", () => {
    render(
      <MemoryRouter initialEntries={["/ban-cham"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText("Chế độ Bàn chấm")).toBeTruthy();
  });
});
