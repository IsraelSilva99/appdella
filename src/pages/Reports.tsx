import { useState, useEffect } from 'react';
import axios from 'axios';
import { Printer, CurrencyDollar, Package, TrendUp } from '@phosphor-icons/react';
import { CupcakeIcon } from '../components/CupcakeIcon';
import { motion } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatQuantity, cleanTransactionNotes } from '../utils/format';
import PageHeader from '../components/ui/PageHeader';

interface Recipe {
  id: number;
  name: string;
  description: string;
  yield_amount: number;
  yield_unit: string;
  total_cost: number;
  unit_cost: number;
  profit_margin_percent: number;
  tax_percentage?: number;
  ingredients?: Array<{
    name: string;
    quantity: number;
    unit: string;
    price_unit: number;
  }>;
}

interface Ingredient {
  id: number;
  name: string;
  stock_quantity: number;
  price_unit: number;
  unit: string;
  min_stock_alert: number;
}

export default function Reports() {
  const toast = useToast();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<number | null>(null);
  const [reportType, setReportType] = useState<'recipe' | 'inventory' | 'costs'>('recipe');
  const hideValues = false;
  const [financialMonth, setFinancialMonth] = useState(() => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  useEffect(() => {
    const fetchData = async () => {
      const [recipesRes, ingredientsRes] = await Promise.all([
        axios.get('/api/recipes'),
        axios.get('/api/ingredients')
      ]);
      setRecipes(recipesRes.data);
      setIngredients(ingredientsRes.data);
    };
    fetchData();
  }, []);

  const generateRecipeReport = async () => {
    if (!selectedRecipe) {
      toast.error('Selecione uma receita para gerar o relatório!');
      return;
    }

    try {
      const res = await axios.get(`/api/recipes/${selectedRecipe}`);
      const recipe = res.data;

      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        toast.error('Permita popups no navegador para gerar relatórios. Verifique as configurações do seu navegador.');
        return;
      }

      const marginAndTax = Number(recipe.profit_margin_percent || 0) + Number(recipe.tax_percentage || 0);
      const safeMarginAndTax = marginAndTax >= 100 ? 99.99 : marginAndTax;
      const suggestedPrice = recipe.total_cost ?
        (Number(recipe.total_cost) / (1 - (safeMarginAndTax / 100))) : 0;

      printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Ficha Técnica - ${recipe.name}</title>
        <style>
          @media print {
            @page { margin: 2cm; }
          }
          body {
            font-family: Arial, sans-serif;
            max-width: 800px;
            margin: 0 auto;
            padding: 20px;
            color: #333;
          }
          .header {
            text-align: center;
            border-bottom: 3px solid #F772A3;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .header h1 {
            color: #F772A3;
            margin: 0;
            font-size: 32px;
          }
          .header p {
            color: #666;
            margin: 5px 0;
          }
          .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 30px;
            background: #f9fafb;
            padding: 20px;
            border-radius: 8px;
          }
          .info-item {
            margin-bottom: 10px;
          }
          .info-label {
            font-weight: bold;
            color: #666;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .info-value {
            font-size: 18px;
            color: #111;
            font-weight: bold;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 30px;
          }
          th {
            background: #F772A3;
            color: white;
            padding: 12px;
            text-align: left;
            font-weight: bold;
          }
          td {
            padding: 12px;
            border-bottom: 1px solid #eee;
          }
          tr:hover {
            background: #f9fafb;
          }
          .totals {
            background: #f0fdf4;
            padding: 20px;
            border-radius: 8px;
            border: 2px solid #10b981;
          }
          .totals-row {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            font-size: 16px;
          }
          .totals-row.highlight {
            font-size: 20px;
            font-weight: bold;
            color: #10b981;
            border-top: 2px solid #10b981;
            margin-top: 10px;
            padding-top: 15px;
          }
          .footer {
            margin-top: 40px;
            text-align: center;
            color: #999;
            font-size: 12px;
            border-top: 1px solid #eee;
            padding-top: 20px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${recipe.name}</h1>
          <p>${recipe.description || 'Ficha Técnica de Produção'}</p>
          <p style="font-size: 12px; color: #999;">Data: ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>
        </div>
        
        <div class="info-grid">
          <div class="info-item">
            <div class="info-label">Rendimento</div>
            <div class="info-value">${formatQuantity(recipe.yield_amount)} ${recipe.yield_unit}</div>
          </div>
          <div class="info-item">
            <div class="info-label">Custo Total</div>
            <div class="info-value">${formatCurrency(recipe.total_cost, hideValues)}</div>
          </div>
          <div class="info-item">
            <div class="info-label">Custo Unitário</div>
            <div class="info-value">${formatCurrency((Number(recipe.total_cost) || 0) / (Number(recipe.yield_amount) || 1), hideValues)}</div>
          </div>
          <div class="info-item">
            <div class="info-label">Margem de Lucro</div>
            <div class="info-value">${hideValues ? '***' : Number(recipe.profit_margin_percent)}%</div>
          </div>
        </div>

        <h2 style="color: #F772A3; margin-bottom: 15px;">Ingredientes</h2>
        <table>
          <thead>
            <tr>
              <th>Ingrediente</th>
              <th style="text-align: right;">Quantidade</th>
              <th style="text-align: right;">Custo Unit.</th>
              <th style="text-align: right;">Custo Total</th>
            </tr>
          </thead>
          <tbody>
            ${recipe.ingredients.map((ing: any) => {
              const displayName = ing.ingredient_name || ing.sub_recipe_name || ing.name || 'Desconhecido';
              const priceUnit = ing.ingredient_price || (ing.total_cost ? ing.total_cost / ing.yield_amount : 0) || ing.price_unit || (ing.cost / ing.quantity) || 0;
              const totalCost = ing.cost || (Number(ing.quantity) * Number(priceUnit)) || 0;
              const displayUnit = ing.ingredient_unit || ing.sub_recipe_unit || ing.unit || '';
              return `
              <tr>
                <td>${displayName}</td>
                <td style="text-align: right;">${formatQuantity(ing.quantity)} ${ing.unit}</td>
                <td style="text-align: right;">${formatCurrency(priceUnit, hideValues)}/${displayUnit}</td>
                <td style="text-align: right;">${formatCurrency(totalCost, hideValues)}</td>
              </tr>
              `;
            }).join('')}
          </tbody>
        </table>

        ${recipe.instructions ? `
        <div style="margin-top: 30px; margin-bottom: 20px;">
          <h2 style="color: #F772A3; margin-bottom: 15px;">Modo de Preparo</h2>
          <div style="background: #fff; padding: 20px; border-radius: 8px; border: 1px solid #e5e7eb; white-space: pre-wrap; font-size: 14px; line-height: 1.6; color: #374151;">${recipe.instructions}</div>
        </div>
        ` : ''}

        <div class="totals">
          <div class="totals-row">
            <span>Custo Total dos Ingredientes:</span>
            <span>${formatCurrency(recipe.total_cost, hideValues)}</span>
          </div>
          <div class="totals-row">
            <span>Custo por ${recipe.yield_unit}:</span>
            <span>${formatCurrency((Number(recipe.total_cost) || 0) / (Number(recipe.yield_amount) || 1), hideValues)}</span>
          </div>
          <div class="totals-row highlight">
            <span>Preço Sugerido (${hideValues ? '***' : Number(recipe.profit_margin_percent)}% lucro):</span>
            <span>${formatCurrency(suggestedPrice, hideValues)}</span>
          </div>
        </div>

        <div class="footer">
          <p>Gerado por AppDella - Sistema de Gestão para Confeitaria</p>
        </div>
      </body>
      </html>
    `);
      printWindow.document.close();
      printWindow.print();
    } catch (error) {
      console.error('Erro ao gerar relatório:', error);
      toast.error('Erro ao gerar o relatório. Tente novamente.');
    }
  };

  const generateInventoryReport = () => {
    if (ingredients.length === 0) {
      toast.error('Você precisa cadastrar ingredientes antes de gerar o inventário!');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Permita popups no navegador para gerar relatórios. Verifique as configurações do seu navegador.');
      return;
    }

    try {
      const totalValue = ingredients.reduce((sum, ing) => sum + (Number(ing.stock_quantity) * Number(ing.price_unit)), 0);
      const lowStockItems = ingredients.filter(ing => Number(ing.stock_quantity) <= Number(ing.min_stock_alert) && Number(ing.min_stock_alert) > 0);

      printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Relatório de Inventário</title>
        <style>
          @media print {
            @page { margin: 2cm; }
          }
          body {
            font-family: Arial, sans-serif;
            max-width: 1000px;
            margin: 0 auto;
            padding: 20px;
            color: #333;
          }
          .header {
            text-align: center;
            border-bottom: 3px solid #3b82f6;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .header h1 {
            color: #3b82f6;
            margin: 0;
          }
          .summary {
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 20px;
            margin-bottom: 30px;
          }
          .summary-card {
            background: #f9fafb;
            padding: 20px;
            border-radius: 8px;
            text-align: center;
          }
          .summary-label {
            color: #666;
            font-size: 12px;
            text-transform: uppercase;
          }
          .summary-value {
            color: #111;
            font-size: 24px;
            font-weight: bold;
            margin-top: 5px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
            font-size: 14px;
          }
          th {
            background: #3b82f6;
            color: white;
            padding: 10px;
            text-align: left;
          }
          td {
            padding: 10px;
            border-bottom: 1px solid #eee;
          }
          .low-stock {
            background: #fef3c7;
          }
          .alert {
            background: #fee2e2;
            padding: 15px;
            border-radius: 8px;
            margin-bottom: 20px;
            border-left: 4px solid #ef4444;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Relatório de Inventário</h1>
          <p>Data: ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} às ${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>
        </div>

        <div class="summary">
          <div class="summary-card">
            <div class="summary-label">Total de Itens</div>
            <div class="summary-value">${ingredients.length}</div>
          </div>
          <div class="summary-card">
            <div class="summary-label">Valor em Estoque</div>
            <div class="summary-value">${formatCurrency(totalValue, hideValues)}</div>
          </div>
          <div class="summary-card">
            <div class="summary-label">Alertas Críticos</div>
            <div class="summary-value" style="color: #ef4444;">${lowStockItems.length}</div>
          </div>
        </div>

        ${lowStockItems.length > 0 ? `
          <div class="alert">
            <strong>ATENCAO:</strong> ${lowStockItems.length} ${lowStockItems.length === 1 ? 'item esta' : 'itens estao'} com estoque abaixo do minimo
          </div>
        ` : ''}

        <h2>Inventário Completo</h2>
        <table>
          <thead>
            <tr>
              <th>Ingrediente</th>
              <th style="text-align: right;">Estoque</th>
              <th style="text-align: right;">Mínimo</th>
              <th style="text-align: right;">Preço/Un</th>
              <th style="text-align: right;">Valor Total</th>
            </tr>
          </thead>
          <tbody>
            ${ingredients.map(ing => `
              <tr class="${Number(ing.stock_quantity) <= Number(ing.min_stock_alert) && Number(ing.min_stock_alert) > 0 ? 'low-stock' : ''}">
                <td>${ing.name}</td>
                <td style="text-align: right;">${formatQuantity(ing.stock_quantity)} ${ing.unit}</td>
                <td style="text-align: right;">${formatQuantity(ing.min_stock_alert)} ${ing.unit}</td>
                <td style="text-align: right;">${formatCurrency(ing.price_unit, hideValues)}</td>
                <td style="text-align: right;">${formatCurrency(Number(ing.stock_quantity) * Number(ing.price_unit), hideValues)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div style="text-align: center; color: #999; font-size: 12px; margin-top: 40px; border-top: 1px solid #eee; padding-top: 20px;">
          <p>Gerado por AppDella - Sistema de Gestão para Confeitaria</p>
        </div>
      </body>
      </html>
    `);
      printWindow.document.close();
      printWindow.print();
    } catch (error) {
      console.error('Erro ao gerar relatório:', error);
      toast.error('Erro ao gerar o relatório. Tente novamente.');
      printWindow.close();
    }
  };

  const generateCostsReport = () => {
    if (recipes.length === 0) {
      toast.error('Você precisa cadastrar receitas antes de gerar o relatório de custos!');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Permita popups no navegador para gerar relatórios. Verifique as configurações do seu navegador.');
      return;
    }

    try {
      const totalCosts = recipes.reduce((sum, r) => sum + (r.total_cost || 0), 0);
      const avgMargin = recipes.length > 0 ?
        recipes.reduce((sum, r) => sum + r.profit_margin_percent, 0) / recipes.length : 0;

      printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Relatório de Custos</title>
        <style>
          @media print {
            @page { margin: 2cm; }
          }
          body {
            font-family: Arial, sans-serif;
            max-width: 1000px;
            margin: 0 auto;
            padding: 20px;
          }
          .header {
            text-align: center;
            border-bottom: 3px solid #10b981;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .header h1 {
            color: #10b981;
            margin: 0;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 14px;
          }
          th {
            background: #10b981;
            color: white;
            padding: 12px;
            text-align: left;
          }
          td {
            padding: 12px;
            border-bottom: 1px solid #eee;
          }
          tr:hover {
            background: #f0fdf4;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Relatório de Custos e Precificação</h1>
          <p>Data: ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>
        </div>

        <table>
          <thead>
            <tr>
              <th>Receita</th>
              <th style="text-align: right;">Rendimento</th>
              <th style="text-align: right;">Custo Total</th>
              <th style="text-align: right;">Custo/Un</th>
              <th style="text-align: right;">Margem</th>
              <th style="text-align: right;">Preço Sugerido</th>
            </tr>
          </thead>
          <tbody>
            ${recipes.map(recipe => {
        const unitCost = (Number(recipe.total_cost) || 0) / (Number(recipe.yield_amount) || 1);
        const marginAndTax = Number(recipe.profit_margin_percent || 0) + Number(recipe.tax_percentage || 0);
        const safeMarginAndTax = marginAndTax >= 100 ? 99.99 : marginAndTax;
        const totalSuggestedPrice = (Number(recipe.total_cost) || 0) / (1 - (safeMarginAndTax / 100));
        const suggestedPrice = totalSuggestedPrice / (Number(recipe.yield_amount) || 1);
        return `
                <tr>
                  <td><strong>${recipe.name}</strong></td>
                  <td style="text-align: right;">${formatQuantity(recipe.yield_amount)} ${recipe.yield_unit}</td>
                  <td style="text-align: right;">${formatCurrency(recipe.total_cost, hideValues)}</td>
                  <td style="text-align: right;">${formatCurrency(unitCost, hideValues)}</td>
                  <td style="text-align: right;">${hideValues ? '***' : Number(recipe.profit_margin_percent)}%</td>
                  <td style="text-align: right;"><strong>${formatCurrency(suggestedPrice, hideValues)}</strong></td>
                </tr>
              `;
      }).join('')}
          </tbody>
        </table>

        <div style="text-align: center; color: #999; font-size: 12px; margin-top: 40px; border-top: 1px solid #eee; padding-top: 20px;">
          <p>Gerado por AppDella</p>
        </div>
      </body>
      </html>
    `);
      printWindow.document.close();
      printWindow.print();
    } catch (error) {
      console.error('Erro ao gerar relatório:', error);
      toast.error('Erro ao gerar o relatório. Tente novamente.');
      printWindow.close();
    }
  };

  const escapeHtml = (value: unknown): string =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const generateFinancialReport = async () => {
    try {
      const token = localStorage.getItem('token');
      const [yearStr, monthStr] = financialMonth.split('-');
      const yearNum = parseInt(yearStr, 10);
      const monthNum = parseInt(monthStr, 10);
      const lastDay = new Date(yearNum, monthNum, 0).getDate();
      const startDate = `${yearStr}-${monthStr}-01`;
      const endDate = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

      const [summaryRes, transactionsRes] = await Promise.all([
        axios.get('/api/financial/summary', {
          headers: { Authorization: `Bearer ${token}` },
          params: { startDate, endDate }
        }),
        axios.get('/api/financial/transactions', {
          headers: { Authorization: `Bearer ${token}` },
          params: { month: financialMonth }
        })
      ]);

      const summary = summaryRes.data;
      const transactions = transactionsRes.data;

      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        toast.error('Permita popups no navegador para gerar relatórios. Verifique as configurações do seu navegador.');
        return;
      }

      const [year, month] = financialMonth.split('-');
      const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
      const monthName = monthNames[parseInt(month) - 1];

      printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Relatório Financeiro - ${monthName}/${year}</title>
        <style>
          @media print {
            @page { margin: 2cm; }
          }
          body {
            font-family: Arial, sans-serif;
            max-width: 1000px;
            margin: 0 auto;
            padding: 20px;
          }
          .header {
            text-align: center;
            border-bottom: 3px solid #8b5cf6;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .header h1 {
            color: #8b5cf6;
            margin: 0;
            font-size: 32px;
          }
          .header p {
            color: #666;
            margin: 5px 0;
          }
          .summary-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 20px;
            margin-bottom: 30px;
          }
          .summary-card {
            background: #f9fafb;
            padding: 20px;
            border-radius: 8px;
            text-align: center;
          }
          .summary-card.receitas { border-bottom: 4px solid #10b981; }
          .summary-card.despesas { border-bottom: 4px solid #ef4444; }
          .summary-card.lucro { border-bottom: 4px solid #3b82f6; }
          .summary-card.margem { border-bottom: 4px solid #8b5cf6; }
          .summary-label {
            font-weight: bold;
            color: #666;
            font-size: 12px;
            text-transform: uppercase;
          }
          .summary-value {
            font-size: 24px;
            color: #111;
            font-weight: bold;
            margin-top: 10px;
          }
          .summary-value.positive { color: #10b981; }
          .summary-value.negative { color: #ef4444; }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 14px;
          }
          th {
            background: #8b5cf6;
            color: white;
            padding: 12px;
            text-align: left;
          }
          td {
            padding: 12px;
            border-bottom: 1px solid #eee;
          }
          tr:hover {
            background: #f5f3ff;
          }
          .type-badge {
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 12px;
            font-weight: bold;
          }
          .type-receita { background: #d1fae5; color: #065f46; }
          .type-despesa { background: #fee2e2; color: #991b1b; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Relatório Financeiro</h1>
          <p>Mês de Referência: ${monthName} / ${year}</p>
        </div>

        <div class="summary-grid">
          <div class="summary-card receitas">
            <div class="summary-label">Total de Receitas</div>
            <div class="summary-value positive">${formatCurrency(Number(summary.receitas || 0), hideValues)}</div>
          </div>
          <div class="summary-card despesas">
            <div class="summary-label">Total de Despesas</div>
            <div class="summary-value negative">${formatCurrency(Number(summary.despesas || 0), hideValues)}</div>
          </div>
          <div class="summary-card lucro">
            <div class="summary-label">Lucro Líquido</div>
            <div class="summary-value ${Number(summary.lucro) >= 0 ? 'positive' : 'negative'}">${formatCurrency(Number(summary.lucro || 0), hideValues)}</div>
          </div>
          <div class="summary-card margem">
            <div class="summary-label">Margem de Lucro</div>
            <div class="summary-value">
              ${hideValues ? '***' : (summary.receitas > 0 ? ((Number(summary.lucro) / Number(summary.receitas)) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '0,0')}%
            </div>
          </div>
        </div>

        <h3>Extrato de Transações</h3>
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Descrição</th>
              <th>Categoria</th>
              <th style="text-align: right;">Valor</th>
            </tr>
          </thead>
          <tbody>
            ${transactions.map((t: any) => `
              <tr>
                <td>${new Date(t.transaction_date).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</td>
                <td>
                  ${escapeHtml(t.description)}
                  ${cleanTransactionNotes(t.notes) ? `<br><small style="color: #666;">${escapeHtml(cleanTransactionNotes(t.notes))}</small>` : ''}
                </td>
                <td>
                  <span style="color: ${escapeHtml(t.category_color || '#666')}">${escapeHtml(t.category_name || 'Sem Categoria')}</span>
                </td>
                <td style="text-align: right; color: ${t.type === 'receita' ? '#10b981' : '#ef4444'}; font-weight: bold;">
                  ${t.type === 'receita' ? '+' : '-'} ${formatCurrency(Number(t.amount || 0), hideValues)}
                </td>
              </tr>
            `).join('')}
            ${transactions.length === 0 ? '<tr><td colspan="4" style="text-align: center; color: #666;">Nenhuma transação registrada neste período.</td></tr>' : ''}
          </tbody>
        </table>

        <div style="text-align: center; color: #999; font-size: 12px; margin-top: 40px; border-top: 1px solid #eee; padding-top: 20px;">
          <p>Gerado por AppDella - Sistema de Gestão para Confeitaria</p>
        </div>
      </body>
      </html>
      `);
      printWindow.document.close();
      printWindow.print();
    } catch (error) {
      console.error('Erro ao gerar relatório financeiro:', error);
      toast.error('Erro ao buscar dados financeiros.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        subtitle="Gere fichas técnicas e relatórios em PDF"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Recipe Technical Sheet */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[var(--ad-surface)] p-6 rounded-lg border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] transition-colors"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)]">
              <CupcakeIcon className="text-[var(--ad-text-secondary)]" size={20} />
            </div>
            <h3 className="font-semibold text-base text-[var(--ad-text)]">Ficha Técnica</h3>
          </div>
          <p className="text-[var(--ad-text-secondary)] text-xs font-medium mb-4">
            Gere a ficha técnica detalhada de uma receita com todos os custos e ingredientes
          </p>
          <select
            value={selectedRecipe || ''}
            onChange={(e) => setSelectedRecipe(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] mb-4 focus:border-[var(--ad-primary)] outline-none text-sm bg-[var(--ad-surface-alt)] text-[var(--ad-text)] font-medium transition-colors"
          >
            <option value="">Selecione uma receita</option>
            {recipes.map(r => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          <button
            onClick={generateRecipeReport}
            disabled={!selectedRecipe}
            className="w-full flex items-center justify-center gap-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text)] px-4 py-2.5 rounded-md hover:bg-[var(--ad-surface-alt)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs font-semibold uppercase tracking-wider"
          >
            <Printer size={16} />
            Gerar Ficha
          </button>
        </motion.div>

        {/* Inventory Report */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[var(--ad-surface)] p-6 rounded-lg border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] transition-colors"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)] text-blue-600">
              <Package size={20} />
            </div>
            <h3 className="font-semibold text-base text-[var(--ad-text)]">Inventário</h3>
          </div>
          <p className="text-[var(--ad-text-secondary)] text-xs font-medium mb-4">
            Relatório completo do inventário atual com valores e alertas de estoque
          </p>
          <div className="bg-blue-50 p-2.5 rounded-md border border-blue-100 mb-4 text-xs">
            <p className="text-blue-900 font-medium">
              <strong>{ingredients.length}</strong> ingredientes cadastrados
            </p>
          </div>
          <button
            onClick={generateInventoryReport}
            className="w-full flex items-center justify-center gap-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-blue-600 px-4 py-2.5 rounded-md hover:bg-blue-50 transition-colors text-xs font-semibold uppercase tracking-wider mt-auto"
          >
            <Printer size={16} />
            Gerar Inventário
          </button>
        </motion.div>

        {/* Costs Report */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[var(--ad-surface)] p-6 rounded-lg border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] transition-colors"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)] text-emerald-600">
              <CurrencyDollar size={20} />
            </div>
            <h3 className="font-semibold text-base text-[var(--ad-text)]">Custos</h3>
          </div>
          <p className="text-[var(--ad-text-secondary)] text-xs font-medium mb-4">
            Análise completa do custo dos ingredientes vendidos (CMV), valor médio por encomenda (Ticket Médio) e preços sugeridos de todas as receitas.
          </p>
          <div className="bg-emerald-50 p-2.5 rounded-md border border-emerald-100 mb-4 text-xs">
            <p className="text-emerald-900 font-medium">
              <strong>{recipes.length}</strong> receitas cadastradas
            </p>
          </div>
          <button
            onClick={generateCostsReport}
            className="w-full flex items-center justify-center gap-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-emerald-600 px-4 py-2.5 rounded-md hover:bg-emerald-50 transition-colors text-xs font-semibold uppercase tracking-wider"
          >
            <Printer size={16} />
            Gerar Relatório
          </button>
        </motion.div>

        {/* Financial Report */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[var(--ad-surface)] p-6 rounded-lg border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] transition-colors"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)] text-violet-600">
              <TrendUp size={20} />
            </div>
            <h3 className="font-semibold text-base text-[var(--ad-text)]">Financeiro</h3>
          </div>
          <p className="text-[var(--ad-text-secondary)] text-xs font-medium mb-4">
            Extrato detalhado de receitas, despesas e lucro do período escolhido
          </p>
          <input
            type="month"
            value={financialMonth}
            onChange={(e) => setFinancialMonth(e.target.value)}
            className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] mb-4 focus:border-[var(--ad-primary)] outline-none text-sm bg-[var(--ad-surface-alt)] text-[var(--ad-text)] font-medium transition-colors"
          />
          <button
            onClick={generateFinancialReport}
            className="w-full flex items-center justify-center gap-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-violet-600 px-4 py-2.5 rounded-md hover:bg-violet-50 transition-colors text-xs font-semibold uppercase tracking-wider"
          >
            <Printer size={16} />
            Gerar Extrato
          </button>
        </motion.div>
      </div>
    </div>
  );
}
