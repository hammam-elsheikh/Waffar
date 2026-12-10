/**
 * Menu service — the Menu pages call these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET /menu-items`, `GET /menu-items/:id/dish-cost`,
 *   `GET/POST /menu-items/:id/recipes`) and the snake_case response is
 *   mapped to the camelCase shape the pages render. The server already
 *   strips prices for kitchen staff (spec §3.2); the mapper keeps the
 *   same stripping as a UX layer, so the page shape is identical in both
 *   modes. Dish cost is owner/manager only — the server returns 403 for
 *   everyone else, and the mock throws the same way.
 * - Otherwise the mock implementation answers from an in-memory store
 *   (localStorage-backed, seeded from the frozen mock constants), so the
 *   frontend works with zero backend for development and demos.
 */
import { API_URL, apiRequest } from './api/client.js';
import { MOCK_MATERIALS, MOCK_MENU_ITEMS, MOCK_RECIPES, MOCK_SALES } from './mockDashboardData.js';
import { canSeeFinancials } from '../utils/permissions.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const ITEMS_KEY = 'waffer.mock.menuItems';
const RECIPES_KEY = 'waffer.mock.recipes';
const SALES_KEY = 'waffer.mock.sales';

function readStore(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? null;
  } catch {
    return null;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore: the data just will not persist */
  }
}

const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);

function getMockItems() {
  let items = readStore(ITEMS_KEY);
  if (!items) {
    items = MOCK_MENU_ITEMS.map((m) => ({ ...m }));
    writeStore(ITEMS_KEY, items);
  }
  return items;
}

function getMockRecipes() {
  let recipes = readStore(RECIPES_KEY);
  if (!recipes) {
    recipes = MOCK_RECIPES.map((r) => ({ ...r, items: r.items.map((it) => ({ ...it })) }));
    writeStore(RECIPES_KEY, recipes);
  }
  return recipes;
}

/** The active recipe version of a dish (mock store). */
function activeMockRecipe(menuItemId) {
  return getMockRecipes().find((r) => r.menuItemId === menuItemId && r.isActive) ?? null;
}

/** Dish cost from the active mock recipe × the materials' unit costs. */
function dishCostMock(menuItemId, branchId) {
  const item = getMockItems().find((m) => m.id === menuItemId);
  if (!item) throw new Error('الطبق ده مش موجود.');
  const recipe = activeMockRecipe(menuItemId);
  if (!recipe) {
    return {
      hasRecipe: false, menuItemId, branchId, version: null,
      lines: [], totalCost: null, price: item.price, margin: null, marginPct: null,
    };
  }
  const lines = recipe.items.map((it) => {
    const material = materialById(it.materialId);
    const unitCost = material?.unitCost ?? 0;
    return {
      ingredientId: it.materialId,
      ingredientName: material?.name ?? it.materialId,
      qty: Number(it.qty),
      unit: material?.baseUnit ?? '',
      unitCost,
      cost: Math.round(it.qty * unitCost * 100) / 100,
      source: 'fefo',
    };
  });
  const totalCost = Math.round(lines.reduce((sum, l) => sum + l.cost, 0) * 100) / 100;
  const margin = Math.round((item.price - totalCost) * 100) / 100;
  return {
    hasRecipe: true,
    menuItemId,
    branchId,
    version: recipe.version,
    lines,
    totalCost,
    price: item.price,
    margin,
    marginPct: item.price > 0 ? Math.round((margin / item.price) * 10000) / 100 : null,
  };
}

/** Shape the pages render (mock seed items already look like this). */
function toPageItem(m, showMoney) {
  const base = {
    id: m.id,
    name: m.name,
    category: m.category,
    activeRecipeVersion: m.activeRecipeVersion ?? activeMockRecipe(m.id)?.version ?? null,
  };
  return showMoney ? { ...base, price: Number(m.price) } : base;
}

function toPageRecipe(r) {
  return {
    id: r.id,
    menuItemId: r.menuItemId,
    menuItemName: MOCK_MENU_ITEMS.find((m) => m.id === r.menuItemId)?.name ?? '',
    version: r.version,
    isActive: Boolean(r.isActive),
    createdBy: r.createdBy ?? '',
    createdAt: r.createdAt ?? null,
    items: r.items.map((it) => ({
      ingredientId: it.materialId,
      ingredientName: materialById(it.materialId)?.name ?? it.materialId,
      unit: materialById(it.materialId)?.baseUnit ?? '',
      qty: Number(it.qty),
    })),
  };
}

async function getMenuItemsMock(role, branchId) {
  await delay();
  const showMoney = canSeeFinancials(role);
  const items = getMockItems().map((m) => toPageItem(m, showMoney));
  // Dish costs ride along with the list now (one call instead of one
  // per dish); the shape matches the API's mapped dish_costs.
  const costs = showMoney
    ? Object.fromEntries(items.map((m) => [m.id, dishCostMock(m.id, branchId)]))
    : {};
  return { items, itemsCount: items.length, showMoney, costs };
}

async function getMenuItemMock(id, role) {
  await delay();
  const item = getMockItems().find((m) => String(m.id) === String(id));
  if (!item) throw new Error('الطبق ده مش موجود.');
  return toPageItem(item, canSeeFinancials(role));
}

async function getDishCostMock(menuItemId, branchId, role) {
  await delay();
  if (!canSeeFinancials(role)) throw new Error('معندكش صلاحية تشوف تكلفة الطبق.');
  return dishCostMock(menuItemId, branchId);
}

async function getRecipesMock(menuItemId, role) {
  await delay();
  const recipes = getMockRecipes()
    .filter((r) => r.menuItemId === menuItemId)
    .sort((a, b) => b.version - a.version)
    .map(toPageRecipe);
  return { recipes };
}

async function createMenuItemMock({ name, category, price }, role) {
  await delay();
  const items = getMockItems();
  const item = {
    id: `d-${Date.now().toString(36)}`,
    name,
    category,
    price: Number(price),
    activeRecipeVersion: null,
  };
  items.push(item);
  writeStore(ITEMS_KEY, items);
  return toPageItem(item, canSeeFinancials(role));
}

async function updateMenuItemMock(id, { name, category, price }, role) {
  await delay();
  const items = getMockItems();
  const item = items.find((m) => String(m.id) === String(id));
  if (!item) throw new Error('الطبق ده مش موجود.');
  if (name !== undefined) item.name = name;
  if (category !== undefined) item.category = category;
  if (price !== undefined) item.price = Number(price);
  writeStore(ITEMS_KEY, items);
  return toPageItem(item, canSeeFinancials(role));
}

async function deleteMenuItemMock(id, role) {
  await delay();
  const items = getMockItems();
  const item = items.find((m) => String(m.id) === String(id));
  if (!item) throw new Error('الطبق ده مش موجود.');
  // Same as the server: a dish with recorded sales cannot be deleted.
  const sales = readStore(SALES_KEY) ?? MOCK_SALES;
  if (sales.some((s) => s.menuItemId === id)) {
    throw new Error('ماينفعش تحذف الطبق ده — عليه مبيعات مسجّلة.');
  }
  writeStore(ITEMS_KEY, items.filter((m) => String(m.id) !== String(id)));
}

async function createRecipeMock(menuItemId, items, role) {
  await delay();
  const recipes = getMockRecipes();
  const versions = recipes.filter((r) => r.menuItemId === menuItemId);
  const version = versions.reduce((max, r) => Math.max(max, r.version), 0) + 1;
  versions.forEach((r) => {
    r.isActive = false;
  });
  const recipe = {
    id: `r-${menuItemId}-v${version}`,
    menuItemId,
    version,
    isActive: true,
    createdBy: 'أنت',
    createdAt: new Date().toISOString(),
    items: items.map((it) => ({ materialId: it.ingredientId, qty: Number(it.qty) })),
  };
  recipes.push(recipe);
  writeStore(RECIPES_KEY, recipes);
  const menuItems = getMockItems();
  const menuItem = menuItems.find((m) => m.id === menuItemId);
  if (menuItem) {
    menuItem.activeRecipeVersion = version;
    writeStore(ITEMS_KEY, menuItems);
  }
  return toPageRecipe(recipe);
}

/** Map one API menu item (snake_case) to the shape the pages render. */
function mapItem(m, showMoney) {
  const base = {
    id: m.id,
    name: m.name,
    category: m.category,
    activeRecipeVersion: m.active_recipe_version ?? null,
  };
  return showMoney && m.price !== undefined ? { ...base, price: Number(m.price) } : base;
}

function mapRecipe(r) {
  return {
    id: r.id,
    menuItemId: r.menu_item_id,
    menuItemName: r.menu_item_name ?? '',
    version: Number(r.version),
    isActive: Boolean(r.is_active),
    createdBy: r.created_by ?? '',
    createdAt: r.created_at ?? null,
    items: (r.items ?? []).map((it) => ({
      ingredientId: it.ingredient_id,
      ingredientName: it.ingredient_name ?? '',
      unit: it.unit ?? '',
      qty: Number(it.qty),
    })),
  };
}

function mapDishCost(d) {
  return {
    hasRecipe: Boolean(d.has_recipe),
    menuItemId: d.menu_item_id,
    branchId: d.branch_id ?? null,
    version: d.version ?? null,
    lines: (d.lines ?? []).map((l) => ({
      ingredientId: l.ingredient_id,
      ingredientName: l.ingredient_name ?? '',
      qty: Number(l.qty),
      unit: l.unit ?? '',
      unitCost: Number(l.unit_cost),
      cost: Number(l.cost),
      source: l.source ?? '',
    })),
    totalCost: d.total_cost === null || d.total_cost === undefined ? null : Number(d.total_cost),
    price: Number(d.price),
    margin: d.margin === null || d.margin === undefined ? null : Number(d.margin),
    marginPct: d.margin_pct === null || d.margin_pct === undefined ? null : Number(d.margin_pct),
  };
}

async function getMenuItemsApi(role, branchId) {
  const data = await apiRequest({
    method: 'get',
    url: '/api/menu-items',
    params: branchId ? { branch_id: branchId } : {},
  });
  const showMoney = canSeeFinancials(role);
  const items = (data.menu_items ?? []).map((m) => mapItem(m, showMoney));
  // Dish costs come inlined with the list (one call instead of one per
  // dish); kitchen never receives the dish_costs key from the server.
  const costs = Object.fromEntries(
    Object.entries(data.dish_costs ?? {}).map(([id, d]) => [id, mapDishCost(d)]),
  );
  return { items, itemsCount: items.length, showMoney, costs };
}

async function getMenuItemApi(id, role) {
  const data = await apiRequest({ method: 'get', url: `/api/menu-items/${id}` });
  return mapItem(data.menu_item, canSeeFinancials(role));
}

async function getDishCostApi(menuItemId, branchId, role) {
  const data = await apiRequest({
    method: 'get',
    url: `/api/menu-items/${menuItemId}/dish-cost`,
    params: { branch_id: branchId },
  });
  return mapDishCost(data.dish_cost);
}

async function getRecipesApi(menuItemId, role) {
  const data = await apiRequest({ method: 'get', url: `/api/menu-items/${menuItemId}/recipes` });
  return { recipes: (data.recipes ?? []).map(mapRecipe) };
}

async function createMenuItemApi({ name, category, price }, role) {
  const data = await apiRequest(
    { method: 'post', url: '/api/menu-items', data: { name, category, price } },
    { needsCsrf: true },
  );
  return mapItem(data.menu_item, canSeeFinancials(role));
}

async function updateMenuItemApi(id, { name, category, price }, role) {
  const data = await apiRequest(
    {
      method: 'put',
      url: `/api/menu-items/${id}`,
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(category !== undefined ? { category } : {}),
        ...(price !== undefined ? { price } : {}),
      },
    },
    { needsCsrf: true },
  );
  return mapItem(data.menu_item, canSeeFinancials(role));
}

async function deleteMenuItemApi(id, role) {
  await apiRequest({ method: 'delete', url: `/api/menu-items/${id}` }, { needsCsrf: true });
}

async function createRecipeApi(menuItemId, items, role) {
  const data = await apiRequest(
    {
      method: 'post',
      url: `/api/menu-items/${menuItemId}/recipes`,
      data: {
        items: items.map((it) => ({ ingredient_id: it.ingredientId, qty: it.qty })),
      },
    },
    { needsCsrf: true },
  );
  return mapRecipe(data.recipe);
}

export async function getMenuItems(role, branchId) {
  return API_URL ? getMenuItemsApi(role, branchId) : getMenuItemsMock(role, branchId);
}

export async function getMenuItem(id, role) {
  return API_URL ? getMenuItemApi(id, role) : getMenuItemMock(id, role);
}

/** Dish cost from the active recipe (FEFO costs). Owner/manager only. */
export async function getDishCost(menuItemId, branchId, role) {
  return API_URL ? getDishCostApi(menuItemId, branchId, role) : getDishCostMock(menuItemId, branchId, role);
}

/** All recipe versions of a dish, newest first. */
export async function getRecipes(menuItemId, role) {
  return API_URL ? getRecipesApi(menuItemId, role) : getRecipesMock(menuItemId, role);
}

export async function createMenuItem(input, role) {
  return API_URL ? createMenuItemApi(input, role) : createMenuItemMock(input, role);
}

export async function updateMenuItem(id, input, role) {
  return API_URL ? updateMenuItemApi(id, input, role) : updateMenuItemMock(id, input, role);
}

/** Refused while the dish has recorded sales (the backend enforces it too). */
export async function deleteMenuItem(id, role) {
  return API_URL ? deleteMenuItemApi(id, role) : deleteMenuItemMock(id, role);
}

/** A new recipe version supersedes the old active one. */
export async function createRecipe(menuItemId, items, role) {
  return API_URL ? createRecipeApi(menuItemId, items, role) : createRecipeMock(menuItemId, items, role);
}
