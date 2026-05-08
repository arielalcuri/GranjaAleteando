# Granja Aleteando | Fresh & Premium

Plataforma de e-commerce completa diseñada para **Granja Aleteando**, una tienda especializada en productos frescos de campo. La aplicación ofrece una experiencia de compra fluida para los clientes y un panel robusto de gestión para el administrador.

## 🚀 Funcionalidades Principales

### Para Clientes:
- **Catálogo Interactivo**: Visualización de productos con imágenes optimizadas, categorías y etiquetas de "Oferta Flash".
- **Sistema de Pesos y Unidades**: Permite agregar productos al carrito seleccionando el peso exacto (en Kg) o la cantidad (en Unidades).
- **Cálculo de Envío Inteligente**: Integración con **Leaflet.js** y **OpenStreetMap** para calcular la distancia desde el local y aplicar costos de envío automáticos basados en reglas de proximidad.
- **Múltiples Métodos de Pago**:
  - **Mercado Pago**: Integración nativa con la API de Checkout Pro para pagos seguros online.
  - **Transferencia Bancaria**: Flujo con copiado automático de Alias/CBU y botón directo para enviar comprobante por WhatsApp.
  - **Efectivo**: Opción de pago contra entrega.
- **Notificaciones Automáticas**: Envío de detalles del pedido al dueño mediante **EmailJS**.

### Para el Administrador:
- **Panel de Control Protegido**: Acceso restringido mediante **Firebase Authentication**.
- **Gestión de Stock y Precios**: CRUD completo de productos con actualización en tiempo real.
- **Gestión de Pedidos**: 
  - Cambio de estados (Pendiente, En Proceso, Enviado).
  - Edición manual de pedidos existentes (agregar/quitar productos, modificar precios/cantidades).
  - Enlace directo a WhatsApp para comunicación inmediata con el cliente.
  - Visualización de comprobantes de pago de Mercado Pago.
- **Reglas de Envío**: Configuración dinámica de costos por kilómetro.

## 🛠️ Stack Tecnológico
- **Frontend**: HTML5, CSS3 (Variables, Animaciones), Bootstrap 5.
- **Lógica**: JavaScript Vanilla (ES6+).
- **Backend/BaaS**: **Firebase** (Firestore para base de datos en tiempo real, Hosting para despliegue y Auth para seguridad).
- **Integraciones**:
  - **Mercado Pago API**: Generación de preferencias de pago y gestión de webhooks/retornos.
  - **EmailJS**: Motor de notificaciones por correo electrónico.
  - **Leaflet & Nominatim**: Motor de mapas y geocodificación de direcciones.
  - **SweetAlert2**: Interfaz amigable para alertas y notificaciones.

## 📁 Estructura del Repositorio
- `/public`: Código fuente del cliente y administrador.
  - `index.html`: Tienda principal.
  - `admin.html`: Panel de administración.
  - `app.js`: Lógica central (Firebase, MP, EmailJS, Mapas).
- `firebase.json` & `firestore.rules`: Configuración de infraestructura y seguridad.
- `.firebaserc`: Alias del proyecto Firebase.

## 🌐 Despliegue
La aplicación está optimizada para **Firebase Hosting**, garantizando rapidez y seguridad mediante HTTPS.

---
© 2025 Granja Aleteando. Desarrollado con foco en la eficiencia y la experiencia de usuario.
