import { getSubscriptionState } from '../utils/subscription';
import { Request, Response } from 'express';
import { query, getConnection } from '../../db';
import type { RowDataPacket } from 'mysql2';
import { AuthRequest } from '../middlewares/auth.middleware';

const hydrateMenu = async (menu: any, isPublic: boolean = false) => {
    const sections = await query('SELECT * FROM menu_sections WHERE menu_id = ? ORDER BY sort_order ASC', [menu.id]) as RowDataPacket[];

    return {
        ...menu,
        sections: await Promise.all(sections.map(async (section: any) => {
            const items = await query(`
          SELECT mi.*, r.name as recipe_name, r.description as recipe_description, r.image_url, COALESCE(ra.is_available, 1) AS is_available, ra.unavailable_reason
          FROM menu_items mi
          JOIN recipes r ON mi.recipe_id = r.id
          LEFT JOIN recipe_availability ra ON ra.recipe_id = r.id
          WHERE mi.section_id = ? ${isPublic ? 'AND mi.is_visible = 1' : ''}
          ORDER BY mi.sort_order ASC
        `, [section.id]);
            return { ...section, items };
        }))
    };
};

const buildMenuSlug = (title?: string) => {
    const base = (title || 'cardapio')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return `${base || 'cardapio'}-${Date.now().toString().slice(-6)}`;
};

const resolvePublicMenu = async (slug: string) => {
    const menus = await query('SELECT * FROM menus WHERE slug = ? AND is_active = 1', [slug]) as RowDataPacket[];
    if (menus.length !== 1) return { menu: null, user: null as any };
    const users = await query('SELECT id, name, is_pro, pro_expires_at FROM users WHERE id = ?', [menus[0].user_id]) as RowDataPacket[];
    return { menu: getSubscriptionState({ is_pro: users[0]?.is_pro, pro_expires_at: users[0]?.pro_expires_at }).isActive ? menus[0] : null, user: users[0] };
};

export const getMenus = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const menus = await query('SELECT * FROM menus WHERE user_id = ? ORDER BY created_at DESC, id DESC', [req.user.id]) as RowDataPacket[];
        const fullMenus = await Promise.all(menus.map(async (menu: any) => hydrateMenu(menu)));

        res.json(fullMenus);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch menu' });
    }
};

export const createMenu = async (req: AuthRequest, res: Response): Promise<void> => {
    const { id, title, description, theme_color, banner_url, contact_phone, instagram, font_family, sections, is_active } = req.body;
    const conn = await getConnection();
    let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        // Validar ownership de todas as receitas
        const allRecipeIds = sections.flatMap((s: any) => s.items.map((i: any) => i.recipe_id));
        if (allRecipeIds.length > 0) {
            const [recipeCheck] = await conn.execute(`SELECT id FROM recipes WHERE id IN (${allRecipeIds.map(() => '?').join(',')}) AND user_id = ?`, [...allRecipeIds, req.user.id]) as any[];
            if (recipeCheck.length !== new Set(allRecipeIds).size) {
                if (transactionActive) { transactionActive = false; await conn.rollback(); }

                res.status(403).json({ error: 'Um ou mais pratos selecionados não pertencem a você.' });
                return;
            }
        }

        let menuId;
        const [existing] = await conn.execute('SELECT id FROM menus WHERE id = ? AND user_id = ?', [id || null, req.user.id]) as any;

        if (existing.length > 0) {
            menuId = existing[0].id;
            await conn.execute(`
        UPDATE menus 
        SET title = COALESCE(?, title), 
            description = COALESCE(?, description), 
            theme_color = COALESCE(?, theme_color), 
            banner_url = COALESCE(?, banner_url), 
            contact_phone = COALESCE(?, contact_phone), 
            instagram = COALESCE(?, instagram), 
            font_family = COALESCE(?, font_family),
            is_active = COALESCE(?, is_active) 
        WHERE id = ?
      `, [title || null, description || null, theme_color || null, banner_url || null, contact_phone || null, instagram || null, font_family || null, typeof is_active === 'boolean' ? (is_active ? 1 : 0) : null, menuId]);

            const [secIds] = await conn.execute('SELECT id FROM menu_sections WHERE menu_id = ?', [menuId]) as any;
            for (const s of secIds) {
                await conn.execute('DELETE FROM menu_items WHERE section_id = ?', [s.id]);
            }
            await conn.execute('DELETE FROM menu_sections WHERE menu_id = ?', [menuId]);
        } else {
            const slug = buildMenuSlug(title);
            const [result] = await conn.execute(`
        INSERT INTO menus (user_id, title, description, theme_color, banner_url, contact_phone, instagram, font_family, slug, is_active) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [req.user.id, title || 'Meu Cardápio', description || null, theme_color || null, banner_url || null, contact_phone || null, instagram || null, font_family || null, slug, typeof is_active === 'boolean' ? (is_active ? 1 : 0) : 1]) as any;
            menuId = result.insertId;
        }

        for (let idx = 0; idx < sections.length; idx++) {
            const section = sections[idx];
            const [secResult] = await conn.execute('INSERT INTO menu_sections (menu_id, name, description, sort_order) VALUES (?, ?, ?, ?)',
                [menuId, section.name, section.description || null, idx]) as any;
            const secId = secResult.insertId;

            for (let iIdx = 0; iIdx < section.items.length; iIdx++) {
                const item = section.items[iIdx];
                const variationsJson = item.variations ? JSON.stringify(item.variations) : null;

                await conn.execute('INSERT INTO menu_items (section_id, recipe_id, price, description_override, variations, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
                    [secId, item.recipe_id, Number(item.price) || 0, item.description_override || null, variationsJson, iIdx]);

                // If the user modified the image_url in the menu builder, we update the recipe's image_url since it belongs there
                if (item.image_url !== undefined) {
                    await conn.execute('UPDATE recipes SET image_url = ? WHERE id = ? AND user_id = ?', [item.image_url || null, item.recipe_id, req.user.id]);
                }
            }
        }

        await conn.commit();
        transactionActive = false;
        res.json({ success: true });
    } catch (err) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        res.status(500).json({ error: 'Failed to save menu' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const getMenuBySlug = async (req: Request, res: Response): Promise<void> => {
    try {
        const resolved = await resolvePublicMenu(req.params.userSlug);
        const menu = resolved.menu;
        let user = resolved.user;

        if (!menu) {
            res.status(404).json({ error: 'Usuário não encontrado' });
            return;
        }

        if (!user) {
            const users = await query('SELECT id, name FROM users WHERE id = ?', [menu.user_id]) as RowDataPacket[];
            user = users[0] || null;
        }

        const featuredItems = await query(`
      SELECT mi.*, r.name as recipe_name, r.description as recipe_description, r.image_url, r.em_destaque, r.category_id
      FROM menu_items mi
      JOIN recipes r ON mi.recipe_id = r.id
      JOIN menu_sections ms ON mi.section_id = ms.id
      WHERE ms.menu_id = ? AND r.em_destaque = 1 AND mi.is_visible = 1
      ORDER BY mi.sort_order ASC
      LIMIT 6
    `, [menu.id]) as RowDataPacket[];

        const fullMenu = {
            ...await hydrateMenu(menu, true),
            user_id: user?.id || menu.user_id,
            user_name: user?.name || undefined,
            featured_items: featuredItems,
        };

        res.json(fullMenu);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Falha ao buscar cardápio' });
    }
};

export const getPublicMenuOld = async (req: Request, res: Response): Promise<void> => {
    try {
        const resolved = await resolvePublicMenu(req.params.slug);
        const menu = resolved.menu;

        if (!menu) {
            res.status(404).json({ error: 'Menu not found' });
            return;
        }

        res.json(await hydrateMenu(menu, true));
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch menu' });
    }
};

export const deleteMenu = async (req: AuthRequest, res: Response): Promise<void> => {
    const menuId = req.params.id;
    const userId = req.user.id;
    const conn = await getConnection();
    let transactionActive = false;

    try {
        await conn.beginTransaction();
        transactionActive = true;

        // Verifica se o cardápio existe e pertence ao usuário
        const [existing] = await conn.execute('SELECT id FROM menus WHERE id = ? AND user_id = ?', [menuId, userId]) as any;
        if (existing.length === 0) {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
            res.status(404).json({ error: 'Cardápio não encontrado ou não pertence a você' });
            return;
        }

        // Limpar itens e secoes antes para contornar possiveis foreign keys s/ CASCADE e sem alterar DB Schema
        const [secIds] = await conn.execute('SELECT id FROM menu_sections WHERE menu_id = ?', [menuId]) as any;
        for (const s of secIds) {
            await conn.execute('DELETE FROM menu_items WHERE section_id = ?', [s.id]);
        }
        await conn.execute('DELETE FROM menu_sections WHERE menu_id = ?', [menuId]);

        // Excluir cardapio
        await conn.execute('DELETE FROM menus WHERE id = ?', [menuId]);

        await conn.commit();
        transactionActive = false;
        res.json({ success: true });
    } catch (err) {
        if (transactionActive) { transactionActive = false; await conn.rollback(); }
        console.error(err);
        res.status(500).json({ error: 'Erro ao excluir cardápio' });
    } finally {
        try {
            if (transactionActive) { transactionActive = false; await conn.rollback(); }
        } finally { conn.release(); }
    }
};

export const getLinktree = async (req: Request, res: Response): Promise<void> => {
    try {
        const reqSlug = req.params.slug;
        if (!reqSlug) {
            res.status(404).json({ error: 'Slug não fornecido' });
            return;
        }

        // Tentar achar o usuario pelo slug oficial
        let users = await query('SELECT id, name, slug FROM users WHERE slug = ?', [reqSlug]) as RowDataPacket[];
        let user = users[0];

        // Se nao achar o usuario, talvez o slug seja de um cardapio.
        if (!user) {
            const menuRows = await query('SELECT user_id FROM menus WHERE slug = ? LIMIT 1', [reqSlug]) as RowDataPacket[];
            if (menuRows.length > 0) {
               users = await query('SELECT id, name, slug FROM users WHERE id = ?', [menuRows[0].user_id]) as RowDataPacket[];
               user = users[0];
            }
        }

        // Fallback Extremo Reverso: Se o usuário logou em uma conta MUITO antiga onde "user.slug" e os menus não batem,
        // mas a UI gerou um slug "israelsilvacontato" baseado em algum outro dado antigo que removeu espaços...
        if (!user) {
            // Tenta encontrar usando o name compactado
            const allUsers = await query('SELECT id, name, slug FROM users') as RowDataPacket[];
            const maybeUser = allUsers.find(u => {
                const nameAsSlug = (u.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                return nameAsSlug === reqSlug;
            });
            if (maybeUser) {
                user = maybeUser;
            }
        }

        // Se MESMO ASSIM o usuário não foi encontrado (banco limpado, ou algo que não faz match), 
        // em vez de quebrar o frontend com 404, retornamos um template limpo
        if (!user) {
            res.json({
                user: {
                    name: "Lojista (Não Encontrado)",
                    slug: reqSlug
                },
                storeSettings: null,
                menus: []
            });
            return;
        }

        // Recuperar configurações da loja
        const storeSettingsRows = await query('SELECT cor_tema, imagem_perfil, imagem_capa, titulo_loja, descricao_loja, cidade, whatsapp, instagram FROM store_settings WHERE user_id = ? LIMIT 1', [user.id]) as RowDataPacket[];
        const storeSettings = storeSettingsRows[0] || null;

        const subscription = await query('SELECT is_pro, pro_expires_at FROM users WHERE id = ?', [user.id]) as RowDataPacket[];
        if (!getSubscriptionState({ is_pro: subscription[0]?.is_pro, pro_expires_at: subscription[0]?.pro_expires_at }).isActive) { res.status(403).json({ error: 'Cardápio indisponível: assinatura Pro inativa.' }); return; }

        // Recuperar TODOS os cardápios ativos desse lojista
        const activeMenus = await query('SELECT id, title, description, banner_url, theme_color, slug FROM menus WHERE user_id = ? AND is_active = 1 ORDER BY created_at DESC, id DESC', [user.id]) as RowDataPacket[];

        res.json({
            user: {
                name: user.name,
                slug: reqSlug
            },
            storeSettings,
            menus: activeMenus
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao buscar linktree' });
    }
};

