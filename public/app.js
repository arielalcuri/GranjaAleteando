// --- CONFIGURACIÓN FIREBASE ---
const firebaseConfig = {
  apiKey: "AIzaSyCOF7bizff-kQYpz7FeQDjikgWTFQMFLI8",
  authDomain: "granja-aleteando.firebaseapp.com",
  projectId: "granja-aleteando",
  storageBucket: "granja-aleteando.firebasestorage.app",
  messagingSenderId: "570222409380",
  appId: "1:570222409380:web:e50007c157e76074e1d831",
  measurementId: "G-786J63MCTZ"
};

const googleApiKey = ""; // REEMPLAZAR CON KEY RESTRINGIDA EN GOOGLE CLOUD CONSOLE

// --- DATOS PARA TRANSFERENCIA (SIN COMISIÓN) ---
const mpAlias = "alepincha90";  
const mpCBU = "0000003100023101716410"; // <--- ¡PON TU CBU/CVU AQUÍ!
const mpTitular = "Alejandro Gabriel Alcuri"; // <--- ¡PON TU NOMBRE AQUÍ!

// COORDENADAS DE LA GRANJA
const SHOP_LAT = -34.6855;
const SHOP_LNG = -58.4925;

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth ? firebase.auth() : null;

// --- CONFIGURACIÓN EMAILJS ---
const EMAILJS_SERVICE_ID = "service_wo6jach";
const EMAILJS_TEMPLATE_ID = "template_3kaixjr"; 
const EMAILJS_PUBLIC_KEY = "NBJPkGAlFcGmoqb2b";

document.addEventListener("DOMContentLoaded", function() {
    if (typeof emailjs !== 'undefined') {
        emailjs.init({
          publicKey: EMAILJS_PUBLIC_KEY,
        });
        console.log("EmailJS v4 Inicializado");
    } else {
        console.error("EmailJS no se cargó correctamente. Revisa si un AdBlocker lo está bloqueando.");
    }
});

let cart = [];
let allProducts = [];
let currentFiltered = [];
let ordersList = {};
let adminProductsList = [];
let shippingRules = []; 
let currentShippingCost = 0; 
let map = null;
let marker = null;
let isDeliveryMode = false;

function obtenerImagenUrl(texto) {
    if (!texto) return 'logo.jpg';
    if (texto.includes('drive.google.com')) {
        try {
            const match = texto.match(/\/d\/(.+?)(\/|$)/);
            if (match && match[1]) return `https://lh3.googleusercontent.com/d/${match[1]}`;
        } catch (e) { return 'logo.jpg'; }
    }
    if (texto.includes('http')) return texto;
    return texto;
}

// ==============================================
//              CLIENTE (TIENDA)
// ==============================================
if (window.location.pathname.includes('index') || window.location.pathname === '/') {
    
    // --- MANEJO DE RETORNO MERCADO PAGO ---
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('status') === 'approved' && urlParams.get('external_reference')) {
        const pId = urlParams.get('payment_id') || urlParams.get('collection_id') || '';
        db.collection('orders').doc(urlParams.get('external_reference')).update({ 
            status: "Pendiente", 
            payment_id: pId,
            mp_query: window.location.search
        }).then(() => {
            Swal.fire('¡Pago Exitoso!', 'Tu pedido fue abonado correctamente con Mercado Pago. En breve lo preparamos.', 'success');
            window.history.replaceState(null, '', window.location.pathname);
            cart = []; updateCartUI();
        });
    }

    db.collection('shipping_rules').orderBy('km', 'asc').onSnapshot(s => {
        shippingRules = [];
        s.forEach(d => { shippingRules.push(d.data()); });
    });

    const productsContainer = document.getElementById('products-container');
    const offersContainer = document.getElementById('offers-container');
    const offersSection = document.getElementById('offers-section');
    
    if(productsContainer) {
        db.collection('products').onSnapshot(snapshot => {
            allProducts = [];
            snapshot.forEach(doc => { allProducts.push({ id: doc.id, ...doc.data() }); });
            currentFiltered = allProducts;
            renderProducts(currentFiltered);
        });
    }

    window.toggleDelivery = (isDelivery) => {
        isDeliveryMode = isDelivery;
        const section = document.getElementById('delivery-section');
        const addressInput = document.getElementById('client-address');
        const shippingDisplay = document.getElementById('shipping-display');

        if (isDelivery) {
            section.style.display = 'block';
            addressInput.setAttribute('required', 'true'); 
        } else {
            section.style.display = 'none';
            addressInput.removeAttribute('required'); 
            currentShippingCost = 0; 
            shippingDisplay.className = 'd-none'; 
        }
        updateCartUI(); 
    };

    window.searchAddressOSM = async () => {
        const addressInput = document.getElementById('client-address').value;
        if (!addressInput) return Swal.fire('Atención', 'Escribí una dirección (Calle y Altura).', 'warning');

        const query = `${addressInput}, Buenos Aires, Argentina`;
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1&addressdetails=1`;

        try {
            const response = await fetch(url);
            const data = await response.json();

            if (data.length === 0) {
                Swal.fire('No encontrada', 'No encontramos esa dirección. Probá "Calle Altura, Barrio".', 'error');
                return;
            }

            const location = data[0];
            const userLat = parseFloat(location.lat);
            const userLng = parseFloat(location.lon);

            document.getElementById('map').style.display = 'block';
            if (!map) {
                map = L.map('map').setView([userLat, userLng], 15);
                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
            } else {
                map.setView([userLat, userLng], 15);
                setTimeout(() => { map.invalidateSize(); }, 200);
            }

            if (marker) map.removeLayer(marker);
            marker = L.marker([userLat, userLng]).addTo(map).bindPopup(location.display_name).openPopup();

            const distKm = calculateDistance(SHOP_LAT, SHOP_LNG, userLat, userLng);
            
            let foundPrice = 0;
            let found = false;
            for (let r of shippingRules) {
                if (distKm <= r.km) {
                    foundPrice = r.price;
                    found = true;
                    break;
                }
            }

            const display = document.getElementById('shipping-display');
            display.className = "d-block mt-1 fw-bold";

            if (!found && shippingRules.length > 0) {
                currentShippingCost = 0;
                display.innerText = `⚠️ Distancia: ${distKm.toFixed(1)}km. (Fuera de zona, coordinar envío)`;
                display.classList.add('text-danger');
                display.classList.remove('text-primary');
            } else {
                currentShippingCost = foundPrice;
                const msg = foundPrice === 0 ? '¡Envío GRATIS!' : `Envío: $${foundPrice}`;
                display.innerText = `📍 A ${distKm.toFixed(1)}km del local - ${msg}`;
                display.classList.add('text-primary');
                display.classList.remove('text-danger');
            }
            updateCartUI(); 

        } catch (error) {
            console.error(error);
            Swal.fire('Error', 'Hubo un problema al conectar con el mapa.', 'error');
        }
    };

    function calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371; 
        const dLat = deg2rad(lat2 - lat1);
        const dLon = deg2rad(lon2 - lon1);
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return R * c;
    }
    function deg2rad(deg) { return deg * (Math.PI/180); }

    function renderProducts(lista) {
        if(productsContainer) productsContainer.innerHTML = '';
        if(offersContainer) offersContainer.innerHTML = '';

        if (lista.length === 0) { 
            if(productsContainer) productsContainer.innerHTML = '<div class="col-12 text-center py-5"><p class="text-muted">No encontramos productos 🐔</p></div>'; 
            if(offersSection) offersSection.style.display = 'none';
            return; 
        }

        const offers = lista.filter(p => p.category === 'oferta');
        const regulars = lista.filter(p => p.category !== 'oferta');

        if (offers.length > 0 && offersContainer && offersSection) {
            offersSection.style.display = 'block';
            offers.forEach(p => offersContainer.innerHTML += createCardHTML(p, true));
        } else if (offersSection) {
            offersSection.style.display = 'none';
        }

        if (regulars.length > 0 && productsContainer) {
            regulars.forEach(p => productsContainer.innerHTML += createCardHTML(p, false));
        }
    }

    function createCardHTML(p, isOffer) {
        const imgUrl = obtenerImagenUrl(p.img);
        const stock = p.stock !== undefined ? p.stock : 0;
        const isKg = p.unitType === 'kg' || !p.unitType;
        const unitLabel = isKg ? 'Kg' : 'Un';

        let opts = '';
        if (isKg) {
            [0.5, 1, 1.5, 2, 2.5, 3, 4, 5].forEach(w => { opts += `<option value="${w}" ${w===1?'selected':''}>${w} Kg</option>`; });
        } else {
            for (let i = 1; i <= 30; i++) { opts += `<option value="${i}">${i} Un</option>`; }
        }

        const btnStyle = isOffer 
            ? `background:#ff6b6b; color:white; border:none; font-weight:700; padding:6px 20px; box-shadow: 0 4px 10px rgba(255, 107, 107, 0.4);`
            : `background:white; color:#ff4757; border:1px solid #ff4757; font-weight:600; padding:6px 20px;`;
        
        const cardStyle = isOffer ? `border:none; background:#fff; box-shadow: 0 10px 20px rgba(0,0,0,0.05); transform: scale(1.02);` : `border:none; box-shadow: var(--card-shadow);`;
        const banner = isOffer ? `<div class="position-absolute top-0 start-0 w-100 text-center text-white fw-bold py-1" style="background:#ff9f43; font-size:0.75rem; letter-spacing:1px; z-index:5;">🔥 OFERTA FLASH</div>` : '';
        const paddingImg = isOffer ? 'padding-top: 35px;' : '';

        let controls = stock > 0 
            ? `<div class="d-flex flex-column align-items-center gap-2">
                    <select id="qty-${p.id}" class="form-select form-select-sm shadow-sm" style="width:100px; border-radius:20px; text-align:center;">${opts}</select>
                    <button onclick="addToCart('${p.id}', '${p.name}', ${p.price}, '${unitLabel}')" class="btn btn-sm rounded-pill" style="${btnStyle}">AGREGAR +</button>
                </div>`
            : `<button class="btn btn-light btn-sm rounded-pill border px-3 text-muted" disabled>Agotado</button>`;

        return `
            <div class="col-md-6 col-lg-3 animate-up">
                <div class="product-card h-100 d-flex flex-column" style="border-radius:20px; overflow:hidden; ${cardStyle} transition:0.3s;">
                    ${banner}
                    <div class="img-container position-relative bg-white" style="height:200px; display:flex; align-items:center; justify-content:center; padding:20px; ${paddingImg}">
                        ${stock<5 && stock>0 ? '<span class="badge-stock text-danger position-absolute top-0 end-0 m-3 bg-white shadow-sm px-2 py-1 rounded-pill small fw-bold" style="top:35px!important">¡Últimos!</span>' : ''}
                        <img src="${imgUrl}" referrerpolicy="no-referrer" onerror="this.src='logo.jpg'" style="max-height:100%; max-width:100%; object-fit:contain;">
                    </div>
                    <div class="card-body d-flex flex-column flex-grow-1 text-center p-3 bg-white">
                        <h5 class="fw-bold text-dark mb-1" style="font-size:1rem;">${p.name}</h5>
                        <p class="fw-bold fs-5 mb-2" style="color:${isOffer ? '#e67e22' : '#ff4757'};">$${p.price} <small class="text-muted fw-normal fs-6">/${unitLabel}</small></p>
                        <div class="mt-auto">${controls}</div>
                    </div>
                </div>
            </div>`;
    }

    // FILTROS
    const searchInput = document.getElementById('search-input');
    const catBtns = document.querySelectorAll('.btn-category');
    const sortSelect = document.getElementById('sort-select');

    function applyFilters() {
        const term = searchInput.value.toLowerCase();
        const activeBtn = document.querySelector('.btn-category.active');
        const cat = activeBtn ? activeBtn.dataset.cat : 'all';
        const sortVal = sortSelect.value;

        let result = allProducts.filter(p => {
            const matchesSearch = p.name.toLowerCase().includes(term);
            if (cat === 'all') return matchesSearch; 
            if (cat === 'oferta') return matchesSearch && p.category === 'oferta';
            const matchesCat = (p.category ? p.category === cat : p.name.toLowerCase().includes(cat.replace(/s$/, '')));
            return matchesSearch && matchesCat;
        });

        if (sortVal === 'asc') result.sort((a, b) => a.price - b.price);
        else if (sortVal === 'desc') result.sort((a, b) => b.price - a.price);

        renderProducts(result);
    }

    if(searchInput) searchInput.addEventListener('input', applyFilters);
    if(sortSelect) sortSelect.addEventListener('change', applyFilters);
    catBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            catBtns.forEach(b => { b.style.background='white'; b.style.color='#555'; b.classList.remove('active'); });
            btn.style.background='#c0392b'; btn.style.color='white'; btn.classList.add('active');
            applyFilters();
        });
    });

    // CONFIRMAR PEDIDO
    const form = document.getElementById('order-form');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (cart.length === 0) return Swal.fire({icon:'warning', title:'Carrito Vacío', confirmButtonColor:'#ff4757'});
            
            const paymentSelect = document.getElementById('payment-method');
            const paymentMethod = paymentSelect ? paymentSelect.value : 'Efectivo';
            
            // Calcular Total Final
            const subtotal = cart.reduce((s, i) => s + (i.price * i.qty), 0);
            const total = subtotal + currentShippingCost;

            // Definir dirección
            let finalAddress = "";
            if (isDeliveryMode) {
                const notes = document.getElementById('client-notes').value;
                const addr = document.getElementById('client-address').value;
                finalAddress = `Envío a: ${addr}` + (notes ? ` (${notes})` : '');
            } else {
                finalAddress = "🏪 Retiro en Local";
            }

            const data = {
                client: document.getElementById('client-name').value,
                email: document.getElementById('client-email') ? document.getElementById('client-email').value : '',
                phone: document.getElementById('client-phone').value,
                address: finalAddress,
                payment: paymentMethod, 
                items: cart, 
                total: total, 
                shippingCost: currentShippingCost, 
                status: paymentMethod === 'Mercado Pago' ? "Pendiente de pago" : "Pendiente",
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            };

            try {
                const docRef = await db.collection('orders').add(data);
                const orderId = docRef.id;

                // Enviar notificación por Mail (en segundo plano para no demorar al cliente)
                sendOrderEmail(data).catch(err => console.error("Error envío mail:", err));

                if (paymentMethod === 'Mercado Pago') {
                    Swal.fire({title: 'Generando pago seguro...', allowOutsideClick: false, didOpen: () => { Swal.showLoading(); }});
                    const preferenceData = {
                        items: [{ title: "Pedido " + data.client, unit_price: total, quantity: 1, currency_id: "ARS" }],
                        back_urls: {
                            success: window.location.origin + window.location.pathname + "?status=approved",
                            failure: window.location.origin + window.location.pathname + "?status=failure",
                            pending: window.location.origin + window.location.pathname + "?status=pending"
                        },
                        auto_return: "approved",
                        external_reference: orderId
                    };
                    const mpResponse = await fetch("https://api.mercadopago.com/checkout/preferences", {
                        method: "POST",
                        headers: { "Authorization": "Bearer REEMPLAZAR_POR_TOKEN_SEGURO_EN_BACKEND", "Content-Type": "application/json" },
                        body: JSON.stringify(preferenceData)
                    });
                    const mpResult = await mpResponse.json();
                    if(mpResult.init_point) { window.location.href = mpResult.init_point; } 
                    else { console.error(mpResult); Swal.fire('Error', 'No se pudo conectar con Mercado Pago.', 'error'); }
                    return; 
                }

                const modalEl = document.getElementById('cartModal');
                if(window.bootstrap && modalEl) { bootstrap.Modal.getInstance(modalEl).hide(); }
                else { const closeBtn = document.querySelector('.btn-close'); if(closeBtn) closeBtn.click(); }

                // LÓGICA DE PAGO (Transferencia manual)
                if (paymentMethod === 'Transferencia') {
                    const itemsList = cart.map(i => `- ${i.name} (${i.qty}${i.unit})`).join('%0A');
                    const wspMsg = `Hola, hice una transferencia por $${total}. Mi pedido es:%0A${itemsList}%0A%0ADatos:%0A${data.client}`;
                    
                    Swal.fire({
                        title: '¡Pedido Registrado!',
                        html: `
                            <div class="text-start bg-light p-3 rounded">
                                <p class="mb-1">Total a transferir: <b class="fs-4">$${total}</b></p>
                                <hr>
                                <p class="mb-1 text-muted small">Transferí a este Alias:</p>
                                <h4 class="text-primary fw-bold mb-2">${mpAlias}</h4>
                                <p class="mb-0 small">CBU: ${mpCBU}<br>Titular: ${mpTitular}</p>
                            </div>
                            <div class="alert alert-warning mt-3 small">
                                ⚠️ <b>Importante:</b> Realizá la transferencia y enviá el comprobante por WhatsApp para preparar tu pedido.
                            </div>
                            <button class="btn btn-outline-primary w-100 mb-2" onclick="navigator.clipboard.writeText('${mpAlias}'); Swal.showValidationMessage('¡Alias copiado!')">📋 Copiar Alias</button>
                            <a href="https://wa.me/5491124052137?text=${wspMsg}" target="_blank" class="btn btn-success w-100">📲 Enviar Comprobante</a>
                        `,
                        showConfirmButton: false,
                        allowOutsideClick: false,
                        showCloseButton: true
                    });
                } else {
                    Swal.fire({title: '¡Pedido en Camino!', text: `Total a abonar en entrega: $${total}`, icon: 'success', confirmButtonColor: '#ff4757'});
                }
                cart = []; updateCartUI();
            } catch (e) { console.error(e); Swal.fire('Error', 'No se pudo enviar.', 'error'); }
        });
    }
}

function addToCart(id, name, price, unit) {
    const sel = document.getElementById(`qty-${id}`);
    const q = sel ? parseFloat(sel.value) : 1;
    cart.push({ id, name, price, qty: q, unit: unit }); 
    updateCartUI();
    const Toast = Swal.mixin({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1500, timerProgressBar: true });
    Toast.fire({ icon: 'success', title: `Agregado: ${q} ${unit}` });
}

function updateCartUI() {
    const count = document.getElementById('cart-count');
    const list = document.getElementById('cart-items');
    const totalSpan = document.getElementById('cart-total');
    if (count) count.innerText = cart.length;
    
    if (list) {
        list.innerHTML = ''; let subtotal = 0;
        if (cart.length === 0) list.innerHTML = '<p class="text-center text-muted py-3">Tu carrito está vacío 🍗</p>';
        else {
            cart.forEach((i, idx) => {
                const sub = i.price * i.qty; subtotal += sub;
                list.innerHTML += `<div class="cart-item-modern"><div class="cart-item-info"><h6 class="mb-0">${i.name}</h6><small class="text-muted fw-bold" style="color:#ff4757!important">${i.qty} ${i.unit} x $${i.price} = $${sub}</small></div><div class="btn-remove" onclick="removeFromCart(${idx})" style="cursor:pointer">×</div></div>`;
            });
        }
        
        const finalTotal = subtotal + currentShippingCost;
        if(totalSpan) totalSpan.innerText = finalTotal;
    }
}
function removeFromCart(i) { cart.splice(i, 1); updateCartUI(); }

// --- FUNCIÓN PARA ENVIAR MAIL DE PEDIDO ---
async function sendOrderEmail(orderData) {
    if (typeof emailjs === 'undefined') return;

    const itemsFormatted = orderData.items.map(i => `- ${i.name} (${i.qty}${i.unit})`).join('\n');
    
    const templateParams = {
        client: orderData.client,
        phone: orderData.phone,
        address: orderData.address,
        payment: orderData.payment,
        items: itemsFormatted,
        total: orderData.total.toLocaleString('es-AR'),
        reply_to: orderData.email || 'no-reply@granja.com'
    };

    try {
        console.log("Intentando enviar mail con:", templateParams);
        const res = await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams);
        console.log('Notificación por mail enviada con éxito.', res);
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Notificación enviada al dueño',
            showConfirmButton: false,
            timer: 3000
        });
    } catch (error) {
        console.error('Error al enviar mail (detalle):', error);
        if (error.text) console.error('Mensaje de error de EmailJS:', error.text);
    }
}

// ==============================================
//              ADMIN
// ==============================================
if (window.location.pathname.includes('admin')) {
    auth.onAuthStateChanged(u => {
        document.getElementById('login-screen').style.display = u ? 'none' : 'flex';
        document.getElementById('dashboard').style.display = u ? 'block' : 'none';
        if(u) initAdmin();
    });
    window.login = () => { auth.signInWithEmailAndPassword(document.getElementById('admin-email').value, document.getElementById('admin-pass').value).catch(e => Swal.fire('Error', e.message, 'error')); };
    window.logout = () => auth.signOut();

    function initAdmin() {
        db.collection('shipping_rules').orderBy('km', 'asc').onSnapshot(s => {
            const t = document.getElementById('shipping-table');
            if(t) t.innerHTML = '';
            s.forEach(d => {
                const r = d.data();
                if(t) t.innerHTML += `<tr><td>Hasta ${r.km} Km</td><td>$${r.price}</td><td><button class="btn btn-sm btn-danger" onclick="delShipRule('${d.id}')">🗑️</button></td></tr>`;
            });
        });

        db.collection('orders').orderBy('timestamp', 'desc').onSnapshot(s => {
            const t = document.getElementById('orders-table'); t.innerHTML = '';
            ordersList = {};
            s.forEach(d => {
                const o = d.data();
                ordersList[d.id] = o;
                const itemsTxt = o.items ? o.items.map(i => `${i.name} (${i.qty}${i.unit})`).join(', ') : 'Varios';
                const safeItems = itemsTxt.replace(/'/g, "\\'");
                // Muestra el medio de pago
                let badge = '';
                if(o.payment === 'Transferencia') badge = '<span class="badge bg-primary">Transf.</span>';
                else if(o.payment === 'Mercado Pago') {
                    let pId = o.payment_id && o.payment_id !== 'null' ? o.payment_id : '';
                    let mpIcon = pId ? `<a href="https://www.mercadopago.com.ar/activities/1?q=${pId}" target="_blank" title="Ver comprobante MP" style="text-decoration:none; margin-left: 5px; font-size:1.2rem;">🔍</a>` : '';
                    badge = `<span class="badge bg-info text-dark align-middle">MP</span> ${mpIcon}`;
                } else badge = '<span class="badge bg-secondary">Efec.</span>';
                let statusBorder = o.status==='En proceso'?'#0dcaf0':(o.status==='Enviado'?'#198754':(o.status==='Pendiente de pago'?'red':'orange'));
                const statusSelector = `<select class="form-select form-select-sm mb-2 fw-bold" style="border:2px solid ${statusBorder};cursor:pointer;" onchange="updOrder('${d.id}',this.value)"><option value="Pendiente" ${o.status==='Pendiente'?'selected':''}>🟡 Pendiente</option><option value="En proceso" ${o.status==='En proceso'?'selected':''}>🔵 En Proceso</option><option value="Enviado" ${o.status==='Enviado'?'selected':''}>🟢 Enviado</option></select>`;
                const wsp = `<button class="btn btn-sm btn-outline-success w-100" onclick="wsp('${o.phone}','${o.client}','${o.status}','${o.payment}',${o.total}, '${safeItems}')">WhatsApp</button>`;
                const delBtn = `<button class="btn btn-sm btn-outline-danger w-100 mt-1" onclick="delOrder('${d.id}')">🗑️ Eliminar</button>`;
                const editBtn = `<button class="btn btn-sm btn-primary w-100 mt-1" onclick="openEditOrderModal('${d.id}')">✏️ Editar</button>`;
                t.innerHTML += `<tr><td><strong>${o.client}</strong><br>${badge}</td><td><small>${itemsTxt}</small><br><b>$${o.total}</b></td><td width="160">${statusSelector}</td><td width="120">${wsp} ${editBtn} ${delBtn}</td></tr>`;
            });
        });

        db.collection('products').onSnapshot(s => {
            const t = document.getElementById('products-table'); t.innerHTML = '';
            adminProductsList = [];
            s.forEach(d => {
                const p = d.data();
                adminProductsList.push(p);
                const catBadge = p.category ? `<span class="badge bg-light text-dark border">${p.category.toUpperCase()}</span>` : '-';
                const editCatBtn = `<button class="btn btn-sm btn-outline-secondary" onclick="editCategory('${d.id}', '${p.category || 'pollo'}')" title="Cambiar Categoría">🏷️</button>`;
                const unitLabel = p.unitType === 'un' ? 'Un' : 'Kg';
                const editUnitBtn = `<button class="btn btn-sm btn-outline-secondary" onclick="editUnit('${d.id}', '${p.unitType || 'kg'}')" title="Cambiar Unidad">⚖️</button>`;
                t.innerHTML += `<tr><td><img src="${obtenerImagenUrl(p.img)}" referrerpolicy="no-referrer" onerror="this.src='logo.jpg'" class="img-thumb"></td><td>${p.name}</td><td>${catBadge}</td><td>${unitLabel}</td><td>$${p.price}</td><td>${p.stock}</td><td><div class="btn-group"><button class="btn btn-sm btn-outline-primary" onclick="editPrice('${d.id}',${p.price})">💲</button> <button class="btn btn-sm btn-outline-dark" onclick="editStock('${d.id}',${p.stock})">📦</button> ${editCatBtn} ${editUnitBtn} <button class="btn btn-sm btn-danger" onclick="delProd('${d.id}')">🗑️</button></div></td></tr>`;
            });
        });
    }

    function getProductOptions(selectedName) {
        let html = `<option value="">-- Seleccionar Producto --</option>`;
        const sorted = adminProductsList.sort((a,b) => a.name.localeCompare(b.name));
        sorted.forEach(p => {
            const unit = p.unitType === 'un' ? 'Un' : 'Kg';
            const isSel = p.name === selectedName ? 'selected' : '';
            html += `<option value="${p.name}" data-price="${p.price}" data-unit="${unit}" ${isSel}>${p.name}</option>`;
        });
        return html;
    }

    window.updateRowFromSelect = (select) => {
        const row = select.closest('tr');
        const selectedOption = select.options[select.selectedIndex];
        if (selectedOption.value !== "") {
            row.querySelector('.item-price').value = selectedOption.getAttribute('data-price');
            row.querySelector('.item-unit-display').innerText = selectedOption.getAttribute('data-unit');
        }
        recalcTotal();
    };

    let currentEditingOrderId = null;

    window.openEditOrderModal = (id) => {
        const order = ordersList[id];
        if(!order) return;
        currentEditingOrderId = id;
        const tbody = document.getElementById('edit-order-items');
        tbody.innerHTML = '';
        
        order.items.forEach((item) => {
            const options = getProductOptions(item.name);
            tbody.innerHTML += `
                <tr class="edit-item-row">
                    <td style="min-width:200px;"><select class="form-select form-select-sm item-select" onchange="updateRowFromSelect(this)">${options}</select></td>
                    <td><input type="number" class="form-control form-control-sm item-price" value="${item.price}" onchange="recalcTotal()"></td>
                    <td><div class="input-group input-group-sm"><input type="number" class="form-control item-qty" value="${item.qty}" step="0.1" onchange="recalcTotal()"><span class="input-group-text item-unit-display">${item.unit}</span></div></td>
                    <td class="item-subtotal">$${item.price * item.qty}</td>
                    <td><button class="btn btn-sm btn-danger" onclick="removeEditItem(this)">×</button></td>
                </tr>`;
        });
        recalcTotal();
        new bootstrap.Modal(document.getElementById('editOrderModal')).show();
    };

    window.addManualItem = () => {
        const tbody = document.getElementById('edit-order-items');
        const options = getProductOptions("");
        tbody.innerHTML += `
            <tr class="edit-item-row">
                <td><select class="form-select form-select-sm item-select" onchange="updateRowFromSelect(this)">${options}</select></td>
                <td><input type="number" class="form-control form-control-sm item-price" value="0" onchange="recalcTotal()"></td>
                <td><div class="input-group input-group-sm"><input type="number" class="form-control item-qty" value="1" onchange="recalcTotal()"><span class="input-group-text item-unit-display">Kg</span></div></td>
                <td class="item-subtotal">$0</td>
                <td><button class="btn btn-sm btn-danger" onclick="removeEditItem(this)">×</button></td>
            </tr>`;
    };

    window.removeEditItem = (btn) => { btn.closest('tr').remove(); recalcTotal(); };

    window.recalcTotal = () => {
        let total = 0;
        document.querySelectorAll('.edit-item-row').forEach(row => {
            const p = parseFloat(row.querySelector('.item-price').value) || 0;
            const q = parseFloat(row.querySelector('.item-qty').value) || 0;
            const sub = p * q;
            total += sub;
            row.querySelector('.item-subtotal').innerText = '$' + sub;
        });
        document.getElementById('edit-order-total').innerText = total;
    };

    window.saveOrderChanges = () => {
        if(!currentEditingOrderId) return;
        const newItems = [];
        let newTotal = 0;
        document.querySelectorAll('.edit-item-row').forEach(row => {
            const select = row.querySelector('.item-select');
            const name = select.options[select.selectedIndex].text; 
            const price = parseFloat(row.querySelector('.item-price').value) || 0;
            const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
            const unit = row.querySelector('.item-unit-display').innerText;
            if(select.value !== "") { newItems.push({ name, price, qty, unit }); newTotal += price * qty; }
        });
        db.collection('orders').doc(currentEditingOrderId).update({ items: newItems, total: newTotal })
          .then(() => { Swal.fire('Guardado', 'Pedido actualizado', 'success'); document.querySelector('#editOrderModal .btn-close').click(); })
          .catch(e => Swal.fire('Error', e.message, 'error'));
    };

    window.updOrder = (id, s) => { db.collection('orders').doc(id).update({ status: s }).then(() => Swal.mixin({toast:true, position:'top-end', showConfirmButton:false, timer:2000}).fire({icon:'success', title:`Estado: ${s}`})); };
    window.delOrder = (id) => { Swal.fire({title:'¿Eliminar este pedido?', text:"Esta acción no se puede deshacer.", icon:'warning', showCancelButton:true, confirmButtonColor:'#d33', cancelButtonColor:'#3085d6', confirmButtonText:'Sí, eliminar', cancelButtonText:'Cancelar'}).then((result) => { if (result.isConfirmed) { db.collection('orders').doc(id).delete().then(() => Swal.fire('Eliminado', 'El pedido ha sido borrado.', 'success')).catch((error) => { console.error(error); Swal.fire('Error', 'Detalle: ' + error.message, 'error'); }); } }); };
    window.delShipRule = (id) => { db.collection('shipping_rules').doc(id).delete(); };

    window.wsp = (p, n, s, pay, t, i) => { 
        let c = p ? p.replace(/\D/g,'') : ''; if(!c.startsWith('54')) c = '549'+c;
        // Texto para WhatsApp
        let msg = s==='Pendiente' ? `Hola ${n} 👋 Recibimos tu pedido de: *${i}*. Total: $${t} (${pay}).` : `Hola ${n} 👋 Tu pedido *${i}* está ${s}. Total: $${t}.`;
        window.open(`https://wa.me/${c}?text=${encodeURIComponent(msg)}`, '_blank');
    };
    window.delProd = (id) => { Swal.fire({title:'¿Borrar?', icon:'warning', showCancelButton:true, confirmButtonColor:'#d33'}).then((r)=>{ if(r.isConfirmed) db.collection('products').doc(id).delete(); }); };
    window.editPrice = (id, c) => { Swal.fire({input:'number', inputValue:c, title:'Nuevo Precio', showCancelButton:true}).then((r)=>{ if(r.isConfirmed) db.collection('products').doc(id).update({price: Number(r.value)}); }); };
    window.editStock = (id, c) => { Swal.fire({input:'number', inputValue:c, title:'Nuevo Stock', showCancelButton:true}).then((r)=>{ if(r.isConfirmed) db.collection('products').doc(id).update({stock: Number(r.value)}); }); };
    const addForm = document.getElementById('add-product-form');
    if(addForm) { addForm.addEventListener('submit', (e) => { e.preventDefault(); db.collection('products').add({ name: document.getElementById('new-prod-name').value, category: document.getElementById('new-prod-cat').value, unitType: document.getElementById('new-prod-unit').value, price: Number(document.getElementById('new-prod-price').value), stock: Number(document.getElementById('new-prod-stock').value), img: document.getElementById('new-prod-img').value }).then(() => { Swal.fire({title:'Guardado', icon:'success', timer:1500, showConfirmButton:false}); addForm.reset(); }); }); }
}