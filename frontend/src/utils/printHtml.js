// Prints a full HTML document string without opening a new tab/window.
// Every module's Print button used to build an HTML string and hand it to
// `window.open("", "_blank")`, which pops a new browser tab/window just to
// immediately trigger its print dialog - annoying, and also silently fails
// if the browser's pop-up blocker eats it. This instead writes the same
// HTML into a hidden off-screen <iframe> on the current page and prints
// that, so the user never leaves (or even sees) a new page.
export function printHtml(htmlContent) {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(htmlContent);
  doc.close();

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  // Give the iframe a tick to finish rendering before printing - calling
  // print() in the same frame as document.write() can print a blank page
  // in some browsers.
  setTimeout(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  }, 150);

  // `afterprint` isn't fired reliably by every browser for iframe windows,
  // so it's paired with a generous fallback timeout as a safety net -
  // whichever fires first removes the iframe.
  iframe.contentWindow.onafterprint = cleanup;
  setTimeout(cleanup, 5000);
}
