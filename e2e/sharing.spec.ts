import { expect, test, type Browser, type Page } from "@playwright/test";

const PASSWORD = "folio-demo";

async function signInAs(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "All documents" })).toBeVisible();
  return page;
}

test("write, format, reload, share view-only, and keep everyone else out", async ({ browser }) => {
  // Priya creates and formats a document.
  const priya = await signInAs(browser, "priya@folio.test");
  await priya.getByRole("button", { name: "New document" }).click();
  await expect(priya).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
  const docUrl = priya.url();

  const title = priya.getByLabel("Document title");
  await title.fill("Launch checklist");
  await title.press("Enter");

  const editor = priya.getByTestId("editor");
  await editor.click();
  await priya.keyboard.type("Ship on ");
  await priya.keyboard.press("ControlOrMeta+b");
  await priya.keyboard.type("Thursday");
  await priya.keyboard.press("ControlOrMeta+b");
  await priya.keyboard.press("Enter");
  await priya.getByRole("button", { name: "Bulleted list" }).click();
  await priya.keyboard.type("Final review");
  await expect(priya.getByTestId("save-status")).toHaveAttribute("data-state", "saved");

  // Everything survives a reload.
  await priya.reload();
  await expect(priya.getByLabel("Document title")).toHaveValue("Launch checklist");
  await expect(editor.locator("strong")).toHaveText("Thursday");
  await expect(editor.locator("ul li")).toHaveText("Final review");

  // Share it with Elena, view only.
  await priya.getByRole("button", { name: "Share", exact: true }).click();
  await priya.getByLabel("Add people by email").fill("elena@folio.test");
  await priya.getByLabel("Access level").selectOption("viewer");
  await priya.getByRole("dialog").getByRole("button", { name: "Share", exact: true }).click();
  await expect(priya.getByTestId("member-list")).toContainText("Elena Ortiz");
  await expect(priya.getByRole("status").filter({ hasText: "can now view" })).toBeVisible();

  // Elena sees it under "Shared with me" and gets a read-only editor.
  const elena = await signInAs(browser, "elena@folio.test");
  const shared = elena.getByTestId("shared-section");
  await expect(shared.getByRole("row", { name: /Launch checklist/ })).toContainText("Can view");
  await expect(elena.getByTestId("owned-section")).not.toContainText("Launch checklist");
  await shared.getByRole("link", { name: "Launch checklist" }).click();
  await expect(elena.getByTestId("editor")).toContainText("Ship on Thursday");
  await expect(elena.getByTestId("editor")).toHaveAttribute("contenteditable", "false");
  await expect(elena.getByRole("toolbar", { name: "Formatting" })).toHaveCount(0);

  // Marcus has no access at all: same page as a document that doesn't exist.
  const marcus = await signInAs(browser, "marcus@folio.test");
  const response = await marcus.goto(docUrl);
  expect(response?.status()).toBe(404);
  await expect(marcus.getByRole("heading", { name: "This document isn't available" })).toBeVisible();
});

test("import a Markdown file as a new document", async ({ browser }) => {
  const marcus = await signInAs(browser, "marcus@folio.test");
  await marcus.getByTestId("dropzone-import-input").setInputFiles({
    name: "standup.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Standup notes\n\n- **Blocked** on review\n- Demo on Friday\n"),
  });
  await expect(marcus).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
  await expect(marcus.getByLabel("Document title")).toHaveValue("Standup notes");
  await expect(marcus.getByTestId("editor").locator("ul li")).toHaveCount(2);
  await expect(marcus.getByTestId("editor").locator("strong")).toHaveText("Blocked");

  await marcus.goto("/");
  await expect(marcus.getByTestId("owned-section")).toContainText("Standup notes");
});

test("unsupported files are refused before upload with the supported types listed", async ({ browser }) => {
  const priya = await signInAs(browser, "priya@folio.test");
  await priya.getByTestId("dropzone-import-input").setInputFiles({
    name: "budget.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7"),
  });
  await expect(priya.getByRole("alert").filter({ hasText: "Folio can import" })).toContainText(
    "Word (.docx), Markdown (.md) or plain text (.txt)",
  );
  await expect(priya).toHaveURL(/\/$/);
});
