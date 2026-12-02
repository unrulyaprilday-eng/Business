const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const documentPath = path.join(root, "data", "document.js");
const pageName = "\u7528\u6237\u6807\u7b7e\u7ba1\u7406";
const url = `${pageName}.html`;
const id = "user_tag_management";

function loadAxureDocument() {
  let loaded;
  vm.runInNewContext(fs.readFileSync(documentPath, "utf8"), {
    $axure: { loadDocument(data) { loaded = data; } }
  });
  if (!loaded || !loaded.sitemap || !Array.isArray(loaded.sitemap.rootNodes)) {
    throw new Error("Unable to read sitemap from data/document.js");
  }
  return loaded;
}

function flatten(nodes, output) {
  nodes.forEach((node) => {
    output.push(node);
    if (Array.isArray(node.children)) flatten(node.children, output);
  });
  return output;
}

const documentData = loadAxureDocument();
const pageDataPath = path.join(root, "files", pageName, "data.js");
if (!fs.existsSync(path.join(root, url)) || !fs.existsSync(pageDataPath)) {
  throw new Error("User tag management page files are missing");
}

let pageData;
vm.runInNewContext(fs.readFileSync(pageDataPath, "utf8"), {
  $axure: { loadCurrentPage(data) { pageData = data; } }
});
if (!pageData || pageData.url !== url || pageData.page.name !== pageName || pageData.page.packageId !== id) {
  throw new Error("User tag management page data does not match its menu identity");
}

const parent = documentData.sitemap.rootNodes.find((node) => node.id === "user_management");
if (!parent || !Array.isArray(parent.children)) throw new Error("user_management menu node not found");
const matches = flatten(documentData.sitemap.rootNodes, []).filter((node) => (
  node.id === id || node.pageName === pageName || node.url === url
));
if (matches.length > 1) throw new Error("Duplicate user tag management menu entries found");

let node = matches[0];
if (node && !parent.children.includes(node)) {
  throw new Error("User tag management menu entry exists outside user_management");
}
if (!node) {
  node = { id, pageName, type: "Wireframe", url, children: [] };
  const memberIndex = parent.children.findIndex((child) => child.id === "user_all_members");
  if (memberIndex < 0) throw new Error("user_all_members menu node not found");
  parent.children.splice(memberIndex + 1, 0, node);
} else {
  node.id = id;
  node.pageName = pageName;
  node.type = "Wireframe";
  node.url = url;
  if (!Array.isArray(node.children)) node.children = [];
}

fs.writeFileSync(documentPath, `$axure.loadDocument(${JSON.stringify(documentData, null, 2)});\n`, "utf8");

const verified = loadAxureDocument();
const verifiedNodes = flatten(verified.sitemap.rootNodes, []).filter((item) => item.id === id);
const verifiedParent = verified.sitemap.rootNodes.find((item) => item.id === "user_management");
if (verifiedNodes.length !== 1 || verifiedNodes[0].url !== url || verifiedNodes[0].pageName !== pageName) {
  throw new Error("User tag management menu verification failed");
}
if (!verifiedParent || !verifiedParent.children.some((child) => child.id === id)) {
  throw new Error("User tag management page was not inserted under user_management");
}
console.log(`${id} registered under user_management`);
