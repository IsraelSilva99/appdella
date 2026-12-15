import { useEffect, useState } from 'react';
import axios from 'axios';

interface DeliveryForm {
  enable_delivery: boolean;
  enable_pickup: boolean;
  delivery_fee: string;
  free_delivery_above: string;
  min_order_value: string;
  pickup_instructions: string;
  delivery_instructions: string;
}

export default function DeliverySettingsSection() {
  const [settings, setSettings] = useState<DeliveryForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

  useEffect(() => {
    let active = true;
    axios.get('/api/delivery-settings', { headers: headers() }).then(({ data }) => {
      if (active) setSettings({
        enable_delivery: Boolean(data.enable_delivery), enable_pickup: Boolean(data.enable_pickup),
        delivery_fee: String(data.delivery_fee ?? 0), free_delivery_above: String(data.free_delivery_above ?? 0),
        min_order_value: String(data.min_order_value ?? 0),
        pickup_instructions: data.pickup_instructions || '', delivery_instructions: data.delivery_instructions || ''
      });
    }).catch(() => { if (active) setMessage('Não foi possível carregar as opções de entrega. Reabra a tela para tentar novamente.'); });
    return () => { active = false; };
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!settings) return;
    if (!settings.enable_delivery && !settings.enable_pickup) { setMessage('Ative a entrega ou a retirada.'); return; }
    const amounts = Object.fromEntries(['delivery_fee', 'free_delivery_above', 'min_order_value'].map(key => [key, Number(settings[key as keyof DeliveryForm])]));
    if (Object.values(amounts).some(value => !Number.isFinite(value) || value < 0)) { setMessage('Informe valores iguais ou maiores que zero.'); return; }
    setSaving(true);
    setMessage('');
    try {
      await axios.put('/api/delivery-settings', { ...settings, ...amounts }, { headers: headers() });
      setMessage('Opções de entrega e retirada salvas.');
    } catch (error: any) {
      setMessage(error.response?.data?.error || 'Não foi possível salvar. Tente novamente.');
    } finally { setSaving(false); }
  }

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg disabled:opacity-50 disabled:bg-gray-100';
  return (
    <section className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6 mb-6">
      <h2 className="text-lg font-bold mb-3">Entrega e retirada</h2>
      {message && <p role="status" className="text-sm mb-3">{message}</p>}
      {!settings ? !message && <p>Carregando opções de entrega...</p> : (
        <form onSubmit={save}>
          <fieldset disabled={saving} className="space-y-4">
            <div className="flex flex-wrap gap-4">
              {(['enable_delivery', 'enable_pickup'] as const).map(key => (
                <label key={key} className="flex items-center gap-2">
                  <input type="checkbox" checked={settings[key]} onChange={event => {
                    const next = { ...settings, [key]: event.target.checked };
                    if (!next.enable_delivery && !next.enable_pickup) { setMessage('Mantenha a entrega ou a retirada ativada.'); return; }
                    setMessage(''); setSettings(next);
                  }} />
                  {key === 'enable_delivery' ? 'Ativar Delivery' : 'Ativar Retirada'}
                </label>
              ))}
            </div>
            <fieldset disabled={!settings.enable_delivery} className="space-y-4 disabled:opacity-50">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {([['delivery_fee', 'Taxa de entrega'], ['free_delivery_above', 'Frete grátis acima de'], ['min_order_value', 'Pedido mínimo para entrega']] as const).map(([key, label]) => (
                  <label key={key} className="block text-sm">{label}
                    <input type="number" min="0" step="0.01" required value={settings[key]} onChange={event => setSettings({ ...settings, [key]: event.target.value })} className={inputClass} />
                  </label>
                ))}
              </div>
              <p className="text-xs text-gray-500">Em “Frete grátis acima de”, zero significa que a taxa de entrega será sempre cobrada.</p>
              <label className="block text-sm">Instruções de entrega
                <textarea value={settings.delivery_instructions} onChange={event => setSettings({ ...settings, delivery_instructions: event.target.value })} className={inputClass} />
              </label>
            </fieldset>
            <label className="block text-sm">Instruções de retirada
              <textarea value={settings.pickup_instructions} onChange={event => setSettings({ ...settings, pickup_instructions: event.target.value })} className={inputClass} />
            </label>
            <button type="submit" className="px-4 py-2 bg-[var(--ad-primary)] text-white rounded-md disabled:opacity-50">
              {saving ? 'Salvando...' : 'Salvar entrega e retirada'}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
