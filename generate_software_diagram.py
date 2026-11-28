"""
BAKAWATCH Software Interface Diagram
Shows the software layers, modules, and interactions within the system.
"""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch
import numpy as np

fig, ax = plt.subplots(figsize=(18, 13))
ax.set_xlim(0, 18)
ax.set_ylim(0, 13)
ax.axis('off')
fig.patch.set_facecolor('white')
ax.set_facecolor('white')

# ── Colours ───────────────────────────────────────────────────────────────────
C_TEAL    = '#1a4731'
C_TEAL2   = '#2d6a4f'
C_NAVY    = '#1a237e'
C_BLUE    = '#1565c0'
C_GREEN   = '#2e7d32'
C_PURPLE  = '#6a1b9a'
C_ORANGE  = '#e65100'
C_RED     = '#c62828'
C_AMBER   = '#f57f17'
C_GRAY    = '#37474f'

# Layer background colours
L_FRONT  = '#e8f5e9'   # Frontend — green tint
L_API    = '#e3f0fb'   # Laravel API — blue tint
L_ML     = '#f3e5f5'   # ML Service — purple tint
L_DB     = '#fff8e1'   # Database — amber tint
L_EXT    = '#fce4ec'   # External services — pink tint

# ── Helpers ───────────────────────────────────────────────────────────────────
def rbox(ax, x, y, w, h, fc='white', ec='#aaa', lw=1.4, r=0.25, z=3):
    ax.add_patch(FancyBboxPatch((x, y), w, h,
                 boxstyle=f"round,pad=0,rounding_size={r}",
                 fc=fc, ec=ec, lw=lw, zorder=z))

def txt(ax, x, y, s, z=6, **kw):
    ax.text(x, y, s, zorder=z, **kw)

def arrow(ax, x1, y1, x2, y2, col, lw=1.8, style='->', cs='arc3,rad=0'):
    ax.annotate('', xy=(x2, y2), xytext=(x1, y1),
                arrowprops=dict(arrowstyle=style, color=col, lw=lw,
                                connectionstyle=cs), zorder=5)

def module(ax, x, y, w, h, title, lines, fc, ec, tc=C_NAVY, z=4):
    """Draw a module box with a title and bullet lines."""
    rbox(ax, x, y, w, h, fc=fc, ec=ec, lw=1.6, r=0.18, z=z)
    txt(ax, x+w/2, y+h-0.22, title, ha='center', va='top',
        fontsize=8.5, fontweight='bold', color=tc, z=z+1)
    for i, line in enumerate(lines):
        txt(ax, x+0.12, y+h-0.42-i*0.185, line,
            ha='left', va='top', fontsize=7.2, color='#333', z=z+1)

def layer_band(ax, x, y, w, h, label, fc, ec, z=2):
    """Draw a full-width layer band with a rotated label."""
    rbox(ax, x, y, w, h, fc=fc, ec=ec, lw=1.8, r=0.3, z=z)
    txt(ax, x+0.28, y+h/2, label, ha='center', va='center',
        fontsize=8.0, fontweight='bold', color=ec,
        rotation=90, z=z+1)

# ════════════════════════════════════════════════════════════════════════════
# TITLE
# ════════════════════════════════════════════════════════════════════════════
txt(ax, 9.0, 12.72, 'BAKAWATCH — Mangrove Monitoring & Restoration System',
    ha='center', fontsize=16, fontweight='bold', color=C_TEAL, z=8)
txt(ax, 9.0, 12.46, 'Software Interface Diagram',
    ha='center', fontsize=10, color='#555', style='italic', z=8)

# ════════════════════════════════════════════════════════════════════════════
# LAYER 1 — PRESENTATION LAYER (Next.js Frontend)
# ════════════════════════════════════════════════════════════════════════════
layer_band(ax, 0.2, 9.9, 0.55, 2.3, 'PRESENTATION\nLAYER', '#c8e6c9', C_GREEN)

rbox(ax, 0.85, 9.9, 16.95, 2.3, fc=L_FRONT, ec=C_GREEN, lw=1.8, r=0.3, z=3)
txt(ax, 9.3, 12.1, 'FRONTEND  —  Next.js 16 · React 19 · Tailwind CSS  (Port 3000)',
    ha='center', fontsize=9.5, fontweight='bold', color=C_GREEN, z=5)

# Frontend modules
frontend_modules = [
    (1.0,  10.1, 2.4, 1.65, 'Auth & Login',
     ['Firebase Auth', 'Sanctum Tokens', 'Role-based Routing',
      'Protected Pages', 'Forgot Password'], C_GREEN),
    (3.6,  10.1, 2.4, 1.65, 'Live Map',
     ['Leaflet.js / Esri Tiles', 'Site Markers & Areas', 'Threat Reports',
      'Zonation Overlay', 'Download Map PDF'], C_BLUE),
    (6.2,  10.1, 2.4, 1.65, 'Sites & Analytics',
     ['Site Detail & Edit', 'Draw Tool (Geoman)', 'Survival Charts',
      'Species Breakdown', 'Growth Forecast'], C_TEAL),
    (8.8,  10.1, 2.4, 1.65, 'Events & Inventory',
     ['Planting Events', 'Event Requests', 'Seedling Inventory',
      'Movement Ledger', 'Zonation Info'], C_ORANGE),
    (11.4, 10.1, 2.4, 1.65, 'Reports & PDF',
     ['DENR/LGU Reports', 'Threat Monitoring', 'Nursery Reports',
      'Map Data PDF', 'Site PDFs'], C_PURPLE),
    (14.0, 10.1, 3.6, 1.65, 'Dashboards (Role-based)',
     ['Super Admin · MENRO Admin', 'Staff · Bantay Bakawan',
      'Participant · DENR Evaluator',
      'Research Evaluator · Public'], C_RED),
]
for x, y, w, h, title, lines, ec in frontend_modules:
    module(ax, x, y, w, h, title, lines, fc='white', ec=ec, tc=ec)

# ════════════════════════════════════════════════════════════════════════════
# LAYER 2 — APPLICATION LAYER (Laravel API)
# ════════════════════════════════════════════════════════════════════════════
layer_band(ax, 0.2, 7.3, 0.55, 2.4, 'APPLICATION\nLAYER', '#bbdefb', C_BLUE)
rbox(ax, 0.85, 7.3, 16.95, 2.4, fc=L_API, ec=C_BLUE, lw=1.8, r=0.3, z=3)
txt(ax, 9.3, 9.52, 'BACKEND API  —  Laravel 11 · PHP 8  (Port 8000)',
    ha='center', fontsize=9.5, fontweight='bold', color=C_BLUE, z=5)

api_modules = [
    (1.0,  7.5, 2.55, 1.65, 'Auth Controller',
     ['POST /auth/firebase', 'POST /auth/logout', 'GET /auth/me',
      'Firebase Token Verify', 'Sanctum Token Issue'], C_BLUE),
    (3.75, 7.5, 2.55, 1.65, 'Sites & Areas',
     ['GET/POST /sites', 'PUT /sites/{id}', 'POST /sites/{id}/areas',
      'RestorationSiteController', 'SiteAreaController'], C_TEAL),
    (6.5,  7.5, 2.55, 1.65, 'Reports & Monitoring',
     ['GET /reports/map', 'POST /reports/analyze', 'PATCH /reports/{id}/review',
      'GET /reports/{id}/timeline', 'ReportController'], C_ORANGE),
    (9.25, 7.5, 2.55, 1.65, 'Events & Requests',
     ['GET /events/all', 'POST /events', 'GET /event-requests',
      'PATCH /event-requests/{id}/review', 'PlantingEventController'], C_PURPLE),
    (12.0, 7.5, 2.55, 1.65, 'Inventory & Analytics',
     ['GET /seedlings', 'POST /seedlings/{id}/movements',
      'GET /analytics/{siteId}', 'GET /analytics/{id}/predict-growth',
      'InventoryMovementController'], C_GREEN),
    (14.75,7.5, 3.0, 1.65, 'Admin & Services',
     ['GET /admin/users', 'GET /admin/logs', 'GET /admin/backup',
      'ActivityLog · ReportService',
      'FirebaseTokenVerifier · FCM'], C_RED),
]
for x, y, w, h, title, lines, ec in api_modules:
    module(ax, x, y, w, h, title, lines, fc='white', ec=ec, tc=ec)

# ════════════════════════════════════════════════════════════════════════════
# LAYER 3 — ML SERVICE
# ════════════════════════════════════════════════════════════════════════════
layer_band(ax, 0.2, 5.5, 0.55, 1.6, 'ML\nSERVICE', '#e1bee7', C_PURPLE)
rbox(ax, 0.85, 5.5, 16.95, 1.6, fc=L_ML, ec=C_PURPLE, lw=1.8, r=0.3, z=3)
txt(ax, 9.3, 6.9, 'ML SERVICE  —  Python 3 · FastAPI · TensorFlow / Keras  (Port 8001)',
    ha='center', fontsize=9.5, fontweight='bold', color=C_PURPLE, z=5)

ml_modules = [
    (1.0,  5.65, 3.8, 1.2, 'Image Classification API',
     ['POST /analyze — accepts image upload',
      'Returns: species name, confidence %',
      'Supports: 13 mangrove species'], C_PURPLE),
    (5.1,  5.65, 3.8, 1.2, 'TensorFlow Keras Model',
     ['Input: 300x300 px image',
      'mangrove_model.keras (trained)',
      'Built-in pixel normalization'], C_PURPLE),
    (9.2,  5.65, 3.8, 1.2, 'Species Label Mapping',
     ['class_labels.json — 13 classes',
      'Avicennia · Rhizophora · Bruguiera',
      'Ceriops · Sonneratia · Nypa · etc.'], C_PURPLE),
    (13.3, 5.65, 4.4, 1.2, 'Integration with Laravel',
     ['Laravel → POST http://127.0.0.1:8001/analyze',
      'Returns JSON: {species, confidence}',
      'Result stored in plantation records'], C_PURPLE),
]
for x, y, w, h, title, lines, ec in ml_modules:
    module(ax, x, y, w, h, title, lines, fc='white', ec=ec, tc=ec)

# ════════════════════════════════════════════════════════════════════════════
# LAYER 4 — DATA LAYER (Database)
# ════════════════════════════════════════════════════════════════════════════
layer_band(ax, 0.2, 3.65, 0.55, 1.65, 'DATA\nLAYER', '#fff9c4', C_AMBER)
rbox(ax, 0.85, 3.65, 16.95, 1.65, fc=L_DB, ec=C_AMBER, lw=1.8, r=0.3, z=3)
txt(ax, 9.3, 5.12, 'DATABASE  —  SQLite (local dev)  /  PostgreSQL (Render.com production)',
    ha='center', fontsize=9.5, fontweight='bold', color=C_AMBER, z=5)

db_modules = [
    (1.0,  3.8, 2.6, 1.2, 'Users & Auth',
     ['users · login_attempts',
      'personal_access_tokens',
      'firebase_uid · roles'], C_AMBER),
    (3.8,  3.8, 2.6, 1.2, 'Sites & Areas',
     ['restoration_sites · site_areas',
      'site_photos · site_species',
      'boundary_geojson'], C_AMBER),
    (6.6,  3.8, 2.6, 1.2, 'Plantation & Monitoring',
     ['plantation_records',
      'monitoring_records',
      'ecosystem_records'], C_AMBER),
    (9.4,  3.8, 2.6, 1.2, 'Reports & Events',
     ['reports · report_updates',
      'report_status_history',
      'planting_events · registrations'], C_AMBER),
    (12.2, 3.8, 2.6, 1.2, 'Inventory',
     ['seedling_inventories',
      'inventory_movements',
      'nurseries · species'], C_AMBER),
    (15.0, 3.8, 2.7, 1.2, 'Admin & Logs',
     ['activity_logs · settings',
      'generated_reports',
      'plantation_event_requests'], C_AMBER),
]
for x, y, w, h, title, lines, ec in db_modules:
    module(ax, x, y, w, h, title, lines, fc='white', ec=ec, tc=ec)

# ════════════════════════════════════════════════════════════════════════════
# LAYER 5 — EXTERNAL SERVICES
# ════════════════════════════════════════════════════════════════════════════
layer_band(ax, 0.2, 1.8, 0.55, 1.65, 'EXTERNAL\nSERVICES', '#fce4ec', C_RED)
rbox(ax, 0.85, 1.8, 16.95, 1.65, fc=L_EXT, ec=C_RED, lw=1.8, r=0.3, z=3)
txt(ax, 9.3, 3.27, 'EXTERNAL SERVICES  —  Third-party integrations',
    ha='center', fontsize=9.5, fontweight='bold', color=C_RED, z=5)

ext_modules = [
    (1.0,  1.95, 3.2, 1.2, 'Firebase Auth',
     ['User identity & passwords',
      'ID token verification',
      'Password reset / email verify'], C_RED),
    (4.4,  1.95, 3.2, 1.2, 'Cloudinary CDN',
     ['Site & monitoring photos',
      'Before/after report images',
      'Secure cloud image storage'], C_RED),
    (7.8,  1.95, 3.2, 1.2, 'Esri World Imagery',
     ['Satellite basemap tiles',
      'World Boundaries & Labels',
      'No API key required'], C_RED),
    (11.2, 1.95, 3.2, 1.2, 'FCM (Firebase Cloud Messaging)',
     ['Push notifications',
      'Event & report alerts',
      'Mobile & web support'], C_RED),
    (14.6, 1.95, 3.1, 1.2, 'Render.com (Production)',
     ['PostgreSQL hosted DB',
      'Laravel API deployment',
      'Continuous deployment'], C_RED),
]
for x, y, w, h, title, lines, ec in ext_modules:
    module(ax, x, y, w, h, title, lines, fc='white', ec=ec, tc=ec)

# ════════════════════════════════════════════════════════════════════════════
# INTER-LAYER ARROWS
# ════════════════════════════════════════════════════════════════════════════
# Frontend ↔ Laravel API
arrow(ax, 4.5, 9.9, 4.5, 9.7, C_BLUE, lw=1.6)
arrow(ax, 5.0, 9.7, 5.0, 9.9, C_GREEN, lw=1.6)
txt(ax, 3.6, 9.78, 'HTTPS REST', fontsize=7.5, color=C_BLUE, z=6)

# Laravel API → ML Service
arrow(ax, 6.5, 7.3, 6.5, 7.1, C_PURPLE, lw=1.6)
arrow(ax, 7.0, 7.1, 7.0, 7.3, C_PURPLE, lw=1.6)
txt(ax, 5.3, 7.18, 'POST /analyze', fontsize=7.5, color=C_PURPLE, z=6)

# Laravel API ↔ Database
arrow(ax, 9.0, 7.3, 9.0, 5.3, C_AMBER, lw=1.6)
arrow(ax, 9.5, 5.3, 9.5, 7.3, C_AMBER, lw=1.6)
txt(ax, 7.8, 6.3, 'Eloquent ORM / SQL', fontsize=7.5, color=C_AMBER, z=6)

# Laravel API ↔ External Services
arrow(ax, 12.0, 7.3, 4.5, 3.45, C_RED, lw=1.4,
      cs='arc3,rad=-0.15')
txt(ax, 7.8, 5.25, 'Firebase · Cloudinary · FCM', fontsize=7.5, color=C_RED, z=6)

# Frontend ↔ Esri (direct)
arrow(ax, 7.0, 9.9, 9.4, 3.45, C_GRAY, lw=1.2,
      cs='arc3,rad=0.1')
txt(ax, 8.7, 6.8, 'Tile requests', fontsize=7.0, color=C_GRAY,
    style='italic', z=6)

# ════════════════════════════════════════════════════════════════════════════
# LEGEND
# ════════════════════════════════════════════════════════════════════════════
rbox(ax, 0.2, 0.15, 17.6, 1.45, fc='white', ec='#90a4ae', lw=1.5, r=0.2, z=5)
txt(ax, 9.0, 1.42, 'LEGEND  —  Software Layers', ha='center',
    fontsize=9.5, fontweight='bold', color='#333', z=6)

legend_items = [
    (0.5,  C_GREEN,  '#c8e6c9', 'Presentation Layer — Next.js Frontend'),
    (4.0,  C_BLUE,   '#bbdefb', 'Application Layer — Laravel 11 API'),
    (7.5,  C_PURPLE, '#e1bee7', 'ML Service — Python / TensorFlow'),
    (11.0, C_AMBER,  '#fff9c4', 'Data Layer — SQLite / PostgreSQL'),
    (14.5, C_RED,    '#fce4ec', 'External Services'),
]
for x, ec, fc, label in legend_items:
    rbox(ax, x, 0.28, 0.4, 0.4, fc=fc, ec=ec, lw=1.5, r=0.08, z=6)
    txt(ax, x+0.55, 0.49, label, va='center', fontsize=7.8, color='#333', z=6)

# ════════════════════════════════════════════════════════════════════════════
# SAVE
# ════════════════════════════════════════════════════════════════════════════
out = r'C:\Users\Kheyse\Desktop\BakaWatch-main\BakaWatch-main\COASTAL WATCH\software-interface-diagram.png'
plt.tight_layout(pad=0.3)
plt.savefig(out, dpi=180, bbox_inches='tight', facecolor=fig.get_facecolor())
print('Saved:', out)
