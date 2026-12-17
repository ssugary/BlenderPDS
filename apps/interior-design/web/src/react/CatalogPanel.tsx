import { CATALOG } from '../catalog/catalog';
import { InteriorController } from '../core/createInteriorApp';

interface CatalogPanelProps {
    controller: InteriorController | null;
}

/** Static furniture catalogue: each button adds one item through a normal add_item op. */
export function CatalogPanel({ controller }: CatalogPanelProps) {
    const categories: string[] = [];
    for (const item of CATALOG) {
        if (!categories.includes(item.category)) {
            categories.push(item.category);
        }
    }

    return (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ fontSize: 14, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#c9c9d4' }}>Catálogo</h2>
            <p style={{ margin: 0, fontSize: 12, color: '#9a9aa6' }}>Clique para adicionar um móvel à sala.</p>
            {categories.map((category) => (
                <div key={category} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#8a8a98' }}>
                        {category}
                    </div>
                    {CATALOG.filter((item) => item.category === category).map((item) => (
                        <button
                            key={item.id}
                            disabled={!controller}
                            onClick={() => controller?.addItem(item.id)}
                            title={`Adicionar ${item.name}`}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                textAlign: 'left',
                                padding: '7px 8px',
                                background: '#25252d'
                            }}
                        >
                            <span
                                style={{
                                    width: 16,
                                    height: 16,
                                    borderRadius: 4,
                                    background: item.defaultColor,
                                    border: '1px solid rgba(255,255,255,0.25)',
                                    flexShrink: 0
                                }}
                            />
                            <span style={{ flex: 1, minWidth: 0 }}>
                                <span style={{ display: 'block', fontSize: 13 }}>{item.name}</span>
                                <span style={{ display: 'block', fontSize: 10, color: '#9a9aa6' }}>
                                    {`${item.dimensions.width} × ${item.dimensions.depth} × ${item.dimensions.height} m`}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            ))}
        </section>
    );
}
