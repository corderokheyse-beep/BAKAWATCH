"""
BAKAWATCH — Combined Hardware + Software Interface Diagrams
White background, single PNG output.
"""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch
import numpy as np

# ══════════════════════════════════════════════════════════════════════════════
# SHARED HELPERS
# ══════════════════════════════════════════════════════════════════════════════
def rbox(ax, x, y, w, h, fc='white', ec='#aaa', lw=1.4, r=0.25, z=3):
    ax.add_patch(FancyBboxPatch((x,y), w, h,
        boxstyle=f"round,pad=0,rounding_size={r}",
        fc=fc, ec=ec, lw=lw, zorder=z))

def txt(ax, x, y, s, z=6, **kw):
    ax.text(x, y, s, zorder=z, **kw)

def arrow(ax, x1, y1, x2, y2, col, lw=1.8, cs='arc3,rad=0'):
    ax.annotate('', xy=(x2,y2), xytext=(x1,y1),
        arrowprops=dict(arrowstyle='->', color=col, lw=lw,
                        connectionstyle=cs), zorder=5)

def module(ax, x, y, w, h, title, lines, fc, ec, tc, z=4):
    rbox(ax, x, y, w, h, fc=fc, ec=ec, lw=1.6, r=0.18, z=z)
    txt(ax, x+w/2, y+h-0.22, title, ha='center', va='top',
        fontsize=8.5, fontweight='bold', color=tc, z=z+1)
    for i, line in enumerate(lines):
        txt(ax, x+0.12, y+h-0.42-i*0.185, line,
            ha='left', va='top', fontsize=7.2, color='#333', z=z+1)

def layer_band(ax, x, y, w, h, label, fc, ec, z=2):
    rbox(ax, x, y, w, h, fc=fc, ec=ec, lw=1.8, r=0.3, z=z)
    txt(ax, x+0.28, y+h/2, label, ha='center', va='center',
        fontsize=7.5, fontweight='bold', color=ec, rotation=90, z=z+1)

def desktop(ax, cx, cy, sc=1.0, z=4):
    mw, mh = 1.3*sc, 1.0*sc
    rbox(ax, cx-mw/2, cy, mw, mh, fc='#1a4731', ec='#0d2b1e', lw=2, r=0.07, z=z)
    sw, sh = mw*0.76, mh*0.62
    rbox(ax, cx-sw/2, cy+mh*0.22, sw, sh, fc='#1b5e20', ec='#a5d6a7', lw=1, r=0.04, z=z+1)
    for i in range(3):
        rbox(ax, cx-sw/2+0.06, cy+mh*0.27+i*(sh/3.4), sw-0.12, 0.08*sc,
             fc='#4caf50', ec='none', r=0.02, z=z+2)
    ax.add_patch(mpatches.Rectangle((cx-0.08*sc, cy-0.19*sc), 0.16*sc, 0.21*sc,
                 fc='#2d6a4f', ec='#0d2b1e', lw=1.2, zorder=z))
    rbox(ax, cx-0.32*sc, cy-0.24*sc, 0.64*sc, 0.08*sc,
         fc='#2d6a4f', ec='#0d2b1e', lw=1.2, r=0.03, z=z)
    rbox(ax, cx-0.42*sc, cy-0.33*sc, 0.84*sc, 0.11*sc,
         fc='#546e7a', ec='#263238', lw=1, r=0.03, z=z)

def phone(ax, cx, cy, sc=1.0, z=4):
    pw, ph = 0.42*sc, 0.80*sc
    rbox(ax, cx-pw/2, cy-ph/2, pw, ph, fc='#1a4731', ec='#0d2b1e', lw=1.8, r=0.1, z=z)
    rbox(ax, cx-pw/2+0.05, cy-ph/2+0.09, pw-0.10, ph-0.16,
         fc='#1b5e20', ec='#a5d6a7', lw=1, r=0.05, z=z+1)
    ax.add_patch(plt.Circle((cx, cy-ph/2+0.045), 0.04*sc,
                 fc='#78909c', ec='white', lw=0.8, zorder=z+1))
    for i in range(2):
        rbox(ax, cx-pw/2+0.07, cy-ph/2+0.17+i*0.14, pw-0.14, 0.07*sc,
             fc='#4caf50', ec='none', r=0.02, z=z+2)

def server(ax, x, y, w, h, z=4):
    rbox(ax, x, y, w, h, fc='#37474f', ec='#263238', lw=1.5, r=0.05, z=z)
    for i, col in enumerate(['#f44336','#ff9800','#4caf50']):
        ax.add_patch(plt.Circle((x+0.18+i*0.14, y+h/2), 0.042,
                     fc=col, ec='none', zorder=z+1))
    for s in range(5):
        rbox(ax, x+0.65+s*0.5, y+h*0.18, 0.38, h*0.64,
             fc='#546e7a', ec='#263238', lw=0.8, r=0.02, z=z+1)

def database(ax, cx, cy, sc=1.0, z=4):
    w, h = 0.72*sc, 1.0*sc
    rbox(ax, cx-w/2, cy, w, h, fc='#1565c0', ec='#0d47a1', lw=1.5, r=0.1, z=z)
    ax.add_patch(mpatches.Ellipse((cx, cy+h), w, 0.24*sc,
                 fc='#1976d2', ec='#0d47a1', lw=1.5, zorder=z+1))
    for i in range(3):
        ly = cy + h*0.22 + i*(h*0.24)
        ax.plot([cx-w/2+0.06, cx+w/2-0.06],[ly,ly],
                color='#bbdefb', lw=1.0, zorder=z+2)

# ══════════════════════════════════════════════════════════════════════════════
# FIGURE — two-row layout
# ══════════════════════════════════════════════════════════════════════════════
fig = plt.figure(figsize=(20, 28))
fig.patch.set_facecolor('white')

# ── SECTION DIVIDER ───────────────────────────────────────────────────────────
# Top half  = Hardware Interface (y: 14–27.5)
# Bottom half = Software Interface (y: 0–13.5)
# We use two separate axes placed on the same figure.

ax1 = fig.add_axes([0, 0.505, 1, 0.49])   # hardware — top 49%
ax2 = fig.add_axes([0, 0.0,   1, 0.50])   # software — bottom 50%

for ax in [ax1, ax2]:
    ax.set_facecolor('white')
    ax.axis('off')

ax1.set_xlim(0, 18); ax1.set_ylim(0, 13)
ax2.set_xlim(0, 18); ax2.set_ylim(0, 13)

# ══════════════════════════════════════════════════════════════════════════════
# ██  HARDWARE INTERFACE DIAGRAM  (ax1)
# ══════════════════════════════════════════════════════════════════════════════
C_T='#1a4731'; C_T2='#2d6a4f'; C_BL='#1565c0'; C_GR='#2e7d32'
C_PU='#6a1b9a'; C_RD='#c62828'; C_NV='#1a237e'

txt(ax1,9,12.72,'BAKAWATCH — Mangrove Monitoring & Restoration System',
    ha='center',fontsize=16,fontweight='bold',color=C_T)
txt(ax1,9,12.46,'Hardware Interface Diagram',
    ha='center',fontsize=10,color='#555',style='italic')

# START
rbox(ax1,5.3,10.6,7.4,0.68,fc='#c8e6c9',ec=C_GR,lw=2.2,r=0.34,z=5)
txt(ax1,9,10.94,'START  ·  Open BAKAWATCH',ha='center',
    fontsize=13.5,fontweight='bold',color=C_GR)
arrow(ax1,9,10.6,9,9.9,C_T,lw=2.5)

# CLIENT DEVICE — top
txt(ax1,9,9.78,'CLIENT DEVICE',ha='center',fontsize=14,fontweight='bold',color=C_T)
txt(ax1,9,9.52,'(User Access: PC · Smartphone · Tablet)',ha='center',fontsize=9,color='#444')
desktop(ax1,8.1,8.45,sc=1.05,z=4)
phone(ax1,9.9,8.85,sc=0.95,z=4)

rbox(ax1,0.3,7.95,4.5,1.65,fc='#e3f0fb',ec='#90caf9',lw=1.5,r=0.25,z=4)
ax1.add_patch(plt.Circle((0.98,8.78),0.38,fc=C_BL,ec='white',lw=1.8,zorder=5))
ax1.annotate('',xy=(1.28,8.78),xytext=(0.70,8.78),
    arrowprops=dict(arrowstyle='->',color='white',lw=2.4),zorder=6)
txt(ax1,1.52,9.22,'SENDS REQUESTS',fontsize=10.5,fontweight='bold',color=C_T)
for i,t in enumerate(['Users sign in and send plantation records,',
    'photos and threat reports to the server.',
    'Via HTTPS REST API with Sanctum tokens.',
    'Devices: PC browser · Android/iOS app']):
    txt(ax1,1.52,9.0-i*0.22,t,fontsize=8.0 if i<3 else 7.9,
        color='#333' if i<3 else '#555',style='normal' if i<3 else 'italic')

rbox(ax1,13.2,7.95,4.5,1.65,fc='#e8f5e9',ec='#a5d6a7',lw=1.5,r=0.25,z=4)
ax1.add_patch(plt.Circle((17.22,8.78),0.38,fc=C_GR,ec='white',lw=1.8,zorder=5))
ax1.plot([17.22,17.22],[9.08,8.68],color='white',lw=2.5,zorder=6)
ax1.annotate('',xy=(17.22,8.52),xytext=(17.22,8.68),
    arrowprops=dict(arrowstyle='->',color='white',lw=2.2),zorder=6)
txt(ax1,13.42,9.22,'RECEIVES DATA',fontsize=10.5,fontweight='bold',color=C_T2)
for i,t in enumerate(['Server returns site data, analytics,',
    'satellite maps and monitoring results.',
    'JSON responses over HTTPS.',
    'Protocol: HTTPS REST JSON / Firebase Auth']):
    txt(ax1,13.42,9.0-i*0.22,t,fontsize=8.0 if i<3 else 7.9,
        color='#333' if i<3 else '#555',style='normal' if i<3 else 'italic')

arrow(ax1,4.8,8.78,7.1,8.78,C_BL,lw=2.0)
arrow(ax1,10.9,8.78,13.2,8.78,C_GR,lw=2.0)
arrow(ax1,9,8.1,9,7.5,C_BL,lw=2.5)

# SERVER
txt(ax1,9,7.38,'SERVER',ha='center',fontsize=14,fontweight='bold',color=C_NV)
txt(ax1,9,7.14,'(Data Processing, Storage & ML Inference)',ha='center',fontsize=9,color='#444')
server(ax1,5.8,6.3,3.4,0.33,z=4)
server(ax1,5.8,5.88,3.4,0.33,z=4)
server(ax1,5.8,5.46,3.4,0.33,z=4)
database(ax1,10.5,5.4,sc=1.0,z=4)

rbox(ax1,13.0,6.52,2.1,0.80,fc='#f3e5f5',ec='#9c27b0',lw=2.0,r=0.15,z=6)
txt(ax1,14.05,7.07,'ML Service',ha='center',fontsize=9.5,fontweight='bold',color=C_PU,z=7)
txt(ax1,14.05,6.86,'TensorFlow / FastAPI',ha='center',fontsize=8.0,color='#555',z=7)
txt(ax1,14.05,6.68,'13 mangrove species',ha='center',fontsize=7.5,color='#777',z=7)
ax1.plot([9.4,11.0,13.0],[5.80,7.02,7.02],
    color='#9c27b0',lw=1.4,linestyle='dashed',zorder=5)
ax1.annotate('',xy=(13.0,7.02),xytext=(12.7,7.02),
    arrowprops=dict(arrowstyle='->',color='#9c27b0',lw=1.4),zorder=5)

rbox(ax1,0.3,5.1,4.5,1.72,fc='#e3f0fb',ec='#90caf9',lw=1.5,r=0.25,z=4)
ax1.add_patch(plt.Circle((0.98,5.96),0.38,fc=C_BL,ec='white',lw=1.8,zorder=5))
ax1.add_patch(plt.Circle((0.98,5.96),0.22,fc='none',ec='white',lw=2.0,zorder=6))
ax1.add_patch(plt.Circle((0.98,5.96),0.09,fc='white',ec='none',zorder=7))
for ang in range(0,360,60):
    r2=np.radians(ang)
    ax1.plot([0.98+0.19*np.cos(r2),0.98+0.30*np.cos(r2)],
             [5.96+0.19*np.sin(r2),5.96+0.30*np.sin(r2)],
             color='white',lw=2.0,zorder=6)
txt(ax1,1.52,6.48,'PROCESS DATA',fontsize=10.5,fontweight='bold',color=C_T)
for i,t in enumerate(['Laravel 11 API validates requests,',
    'processes GPS coordinates, photos','and monitoring records.',
    'ML service classifies mangrove species.',
    'Stack: PHP 8 / Laravel 11 · Python / FastAPI']):
    txt(ax1,1.52,6.26-i*0.22,t,fontsize=8.0 if i<4 else 7.9,
        color='#333' if i<4 else '#555',style='normal' if i<4 else 'italic')

rbox(ax1,13.2,5.1,4.5,1.72,fc='#e8f5e9',ec='#a5d6a7',lw=1.5,r=0.25,z=4)
ax1.add_patch(plt.Circle((17.22,5.96),0.38,fc=C_GR,ec='white',lw=1.8,zorder=5))
txt(ax1,17.22,5.96,'DB',ha='center',va='center',
    fontsize=9.5,fontweight='bold',color='white',z=6)
txt(ax1,13.42,6.48,'DATA MANAGEMENT',fontsize=10.5,fontweight='bold',color=C_T2)
for i,t in enumerate(['SQLite (local dev) / PostgreSQL (prod).',
    'Cloudinary stores site photos and',
    'monitoring before/after images.',
    'Auth: Firebase ID token -> Sanctum token.',
    'Firebase Auth · Cloudinary CDN']):
    txt(ax1,13.42,6.26-i*0.22,t,fontsize=8.0 if i<4 else 7.9,
        color='#333' if i<4 else '#555',style='normal' if i<4 else 'italic')

arrow(ax1,4.8,5.96,5.8,5.96,C_BL,lw=2.0)
arrow(ax1,9.2,5.96,13.2,5.96,C_GR,lw=2.0)
arrow(ax1,9,5.1,9,4.52,C_PU,lw=2.5)

# CLIENT DEVICE — bottom
txt(ax1,9,4.42,'CLIENT DEVICE',ha='center',fontsize=14,fontweight='bold',color=C_T)
txt(ax1,9,4.16,'(Information View & Interaction)',ha='center',fontsize=9,color='#444')
desktop(ax1,8.1,3.1,sc=1.05,z=4)
phone(ax1,9.9,3.5,sc=0.95,z=4)

rbox(ax1,0.3,2.65,4.5,1.78,fc='#f3e5f5',ec='#ce93d8',lw=1.5,r=0.25,z=4)
ax1.add_patch(plt.Circle((0.98,3.54),0.38,fc=C_PU,ec='white',lw=1.8,zorder=5))
ax1.add_patch(plt.Circle((0.98,3.76),0.12,fc='white',ec='none',zorder=6))
theta=np.linspace(np.pi,0,30)
ax1.plot(0.98+0.22*np.cos(theta),3.44+0.14*np.sin(theta),color='white',lw=2.0,zorder=6)
txt(ax1,1.52,4.10,'USER INTERACTION',fontsize=10.5,fontweight='bold',color='#4a148c')
for i,t in enumerate(['MENRO Admin reviews reports & manages',
    'events. Bantay Bakawan logs plantings',
    '& monitors growth. Participant joins events.',
    'All roles access role-specific dashboards.',
    'Roles: Admin · MENRO · Staff · Field · Volunteer']):
    txt(ax1,1.52,3.90-i*0.22,t,fontsize=8.0 if i<4 else 7.9,
        color='#333' if i<4 else '#555',style='normal' if i<4 else 'italic')

rbox(ax1,13.2,2.65,4.5,1.78,fc='#f3e5f5',ec='#ce93d8',lw=1.5,r=0.25,z=4)
ax1.add_patch(plt.Circle((17.22,3.54),0.38,fc=C_PU,ec='white',lw=1.8,zorder=5))
bar_data=[0.13,0.20,0.16,0.26]
for i,bh in enumerate(bar_data):
    rbox(ax1,17.03+i*0.10-0.17,3.36,0.07,bh,fc='white',ec='none',r=0.01,z=6)
ax1.plot([16.98,16.46+0.72],[3.36,3.36],color='white',lw=1.5,zorder=6)
txt(ax1,13.42,4.10,'DISPLAY RESULTS',fontsize=10.5,fontweight='bold',color='#4a148c')
for i,t in enumerate(['Live satellite map with site markers,',
    'growth analytics, inventory reports,',
    'species breakdown & survival charts.',
    'Mangrove zone overlays & draw tool.',
    'Pages: Map · Sites · Events · Analytics · Reports']):
    txt(ax1,13.42,3.90-i*0.22,t,fontsize=8.0 if i<4 else 7.9,
        color='#333' if i<4 else '#555',style='normal' if i<4 else 'italic')

arrow(ax1,4.8,3.54,7.1,3.54,C_PU,lw=2.0)
arrow(ax1,10.9,3.54,13.2,3.54,C_PU,lw=2.0)
arrow(ax1,9,2.65,9,2.1,C_RD,lw=2.5)

rbox(ax1,5.3,1.38,7.4,0.68,fc='#ffcdd2',ec=C_RD,lw=2.2,r=0.34,z=5)
txt(ax1,9,1.72,'END  ·  Report / Dashboard Ready',
    ha='center',fontsize=13.5,fontweight='bold',color=C_RD)

# hardware legend
rbox(ax1,11.5,0.2,6.2,1.65,fc='white',ec='#90a4ae',lw=1.5,r=0.2,z=5)
txt(ax1,14.6,1.72,'LEGEND',ha='center',fontsize=10.5,fontweight='bold',color='#333')
items_hw=[(C_BL,'Request / data sent'),(C_GR,'Response / data returned'),
          (C_PU,'User interaction / info flow'),(C_RD,'Process completion')]
for i,(col,label) in enumerate(items_hw):
    y=1.52-i*0.33
    ax1.plot([11.75,12.35],[y,y],color=col,lw=2.5,zorder=6)
    ax1.annotate('',xy=(12.35,y),xytext=(12.2,y),
        arrowprops=dict(arrowstyle='->',color=col,lw=1.8),zorder=6)
    txt(ax1,12.5,y,label,va='center',fontsize=8.8,color='#333')

# divider line
ax1.axhline(0.0,color='#b0bec5',lw=1.5,linestyle='--',zorder=2)

# ══════════════════════════════════════════════════════════════════════════════
# ██  SOFTWARE INTERFACE DIAGRAM  (ax2)
# ══════════════════════════════════════════════════════════════════════════════
L_FRONT='#e8f5e9'; L_API='#e3f0fb'; L_ML='#f3e5f5'
L_DB='#fff8e1';    L_EXT='#fce4ec'
C_GRN=C_GR; C_BLU=C_BL; C_PRP=C_PU
C_AMB='#f57f17'; C_RDD=C_RD; C_GRY='#37474f'

txt(ax2,9,12.72,'BAKAWATCH — Mangrove Monitoring & Restoration System',
    ha='center',fontsize=16,fontweight='bold',color='#1a4731')
txt(ax2,9,12.46,'Software Interface Diagram',
    ha='center',fontsize=10,color='#555',style='italic')

# Layer 1 — Frontend
layer_band(ax2,0.2,9.9,0.55,2.3,'PRESENTATION\nLAYER','#c8e6c9',C_GRN)
rbox(ax2,0.85,9.9,17.1,2.3,fc=L_FRONT,ec=C_GRN,lw=1.8,r=0.3,z=3)
txt(ax2,9.4,12.1,'FRONTEND  —  Next.js 16 · React 19 · Tailwind CSS  (Port 3000)',
    ha='center',fontsize=9.5,fontweight='bold',color=C_GRN,z=5)
fm=[(1.0,10.1,2.4,1.65,'Auth & Login',
     ['Firebase Auth','Sanctum Tokens','Role-based Routing','Protected Pages','Forgot Password'],C_GRN),
    (3.6,10.1,2.4,1.65,'Live Map',
     ['Leaflet.js / Esri Tiles','Site Markers & Areas','Threat Reports','Zonation Overlay','Download Map PDF'],C_BLU),
    (6.2,10.1,2.4,1.65,'Sites & Analytics',
     ['Site Detail & Edit','Draw Tool (Geoman)','Survival Charts','Species Breakdown','Growth Forecast'],C_T),
    (8.8,10.1,2.4,1.65,'Events & Inventory',
     ['Planting Events','Event Requests','Seedling Inventory','Movement Ledger','Zonation Info'],'#e65100'),
    (11.4,10.1,2.4,1.65,'Reports & PDF',
     ['DENR/LGU Reports','Threat Monitoring','Nursery Reports','Map Data PDF','Site PDFs'],C_PRP),
    (14.0,10.1,3.9,1.65,'Dashboards (Role-based)',
     ['Super Admin · MENRO Admin','Staff · Bantay Bakawan',
      'Participant · DENR Evaluator','Research Evaluator · Public'],C_RDD)]
for x,y,w,h,title,lines,ec in fm:
    module(ax2,x,y,w,h,title,lines,fc='white',ec=ec,tc=ec)

# Layer 2 — Laravel API
layer_band(ax2,0.2,7.3,0.55,2.4,'APPLICATION\nLAYER','#bbdefb',C_BLU)
rbox(ax2,0.85,7.3,17.1,2.4,fc=L_API,ec=C_BLU,lw=1.8,r=0.3,z=3)
txt(ax2,9.4,9.52,'BACKEND API  —  Laravel 11 · PHP 8  (Port 8000)',
    ha='center',fontsize=9.5,fontweight='bold',color=C_BLU,z=5)
am=[(1.0,7.5,2.6,1.65,'Auth Controller',
     ['POST /auth/firebase','POST /auth/logout','GET /auth/me',
      'Firebase Token Verify','Sanctum Token Issue'],C_BLU),
    (3.8,7.5,2.6,1.65,'Sites & Areas',
     ['GET/POST /sites','PUT /sites/{id}','POST /sites/{id}/areas',
      'RestorationSiteController','SiteAreaController'],C_T),
    (6.6,7.5,2.6,1.65,'Reports & Monitoring',
     ['GET /reports/map','POST /reports/analyze','PATCH /reports/{id}/review',
      'GET /reports/{id}/timeline','ReportController'],'#e65100'),
    (9.4,7.5,2.6,1.65,'Events & Requests',
     ['GET /events/all','POST /events','GET /event-requests',
      'PATCH /event-requests/{id}/review','PlantingEventController'],C_PRP),
    (12.2,7.5,2.6,1.65,'Inventory & Analytics',
     ['GET /seedlings','POST /seedlings/{id}/movements',
      'GET /analytics/{siteId}','GET /analytics/{id}/predict-growth',
      'InventoryMovementController'],C_GRN),
    (15.0,7.5,2.9,1.65,'Admin & Services',
     ['GET /admin/users','GET /admin/logs','GET /admin/backup',
      'ActivityLog · ReportService',
      'FirebaseTokenVerifier · FCM'],C_RDD)]
for x,y,w,h,title,lines,ec in am:
    module(ax2,x,y,w,h,title,lines,fc='white',ec=ec,tc=ec)

# Layer 3 — ML
layer_band(ax2,0.2,5.5,0.55,1.6,'ML\nSERVICE','#e1bee7',C_PRP)
rbox(ax2,0.85,5.5,17.1,1.6,fc=L_ML,ec=C_PRP,lw=1.8,r=0.3,z=3)
txt(ax2,9.4,6.9,'ML SERVICE  —  Python 3 · FastAPI · TensorFlow / Keras  (Port 8001)',
    ha='center',fontsize=9.5,fontweight='bold',color=C_PRP,z=5)
mm=[(1.0,5.65,3.9,1.2,'Image Classification API',
     ['POST /analyze — accepts image upload',
      'Returns: species name, confidence %','Supports: 13 mangrove species'],C_PRP),
    (5.1,5.65,3.9,1.2,'TensorFlow Keras Model',
     ['Input: 300x300 px image','mangrove_model.keras (trained)',
      'Built-in pixel normalization'],C_PRP),
    (9.2,5.65,3.9,1.2,'Species Label Mapping',
     ['class_labels.json — 13 classes',
      'Avicennia · Rhizophora · Bruguiera',
      'Ceriops · Sonneratia · Nypa · etc.'],C_PRP),
    (13.3,5.65,4.5,1.2,'Integration with Laravel',
     ['Laravel → POST http://127.0.0.1:8001/analyze',
      'Returns JSON: {species, confidence}',
      'Result stored in plantation records'],C_PRP)]
for x,y,w,h,title,lines,ec in mm:
    module(ax2,x,y,w,h,title,lines,fc='white',ec=ec,tc=ec)

# Layer 4 — Database
layer_band(ax2,0.2,3.65,0.55,1.65,'DATA\nLAYER','#fff9c4',C_AMB)
rbox(ax2,0.85,3.65,17.1,1.65,fc=L_DB,ec=C_AMB,lw=1.8,r=0.3,z=3)
txt(ax2,9.4,5.12,'DATABASE  —  SQLite (local dev)  /  PostgreSQL (Render.com production)',
    ha='center',fontsize=9.5,fontweight='bold',color=C_AMB,z=5)
dm=[(1.0,3.8,2.65,1.2,'Users & Auth',
     ['users · login_attempts','personal_access_tokens','firebase_uid · roles'],C_AMB),
    (3.85,3.8,2.65,1.2,'Sites & Areas',
     ['restoration_sites · site_areas','site_photos · site_species','boundary_geojson'],C_AMB),
    (6.7,3.8,2.65,1.2,'Plantation & Monitoring',
     ['plantation_records','monitoring_records','ecosystem_records'],C_AMB),
    (9.55,3.8,2.65,1.2,'Reports & Events',
     ['reports · report_updates','report_status_history','planting_events · registrations'],C_AMB),
    (12.4,3.8,2.65,1.2,'Inventory',
     ['seedling_inventories','inventory_movements','nurseries · species'],C_AMB),
    (15.25,3.8,2.65,1.2,'Admin & Logs',
     ['activity_logs · settings','generated_reports','plantation_event_requests'],C_AMB)]
for x,y,w,h,title,lines,ec in dm:
    module(ax2,x,y,w,h,title,lines,fc='white',ec=ec,tc=ec)

# Layer 5 — External
layer_band(ax2,0.2,1.8,0.55,1.65,'EXTERNAL\nSERVICES','#fce4ec',C_RDD)
rbox(ax2,0.85,1.8,17.1,1.65,fc=L_EXT,ec=C_RDD,lw=1.8,r=0.3,z=3)
txt(ax2,9.4,3.27,'EXTERNAL SERVICES  —  Third-party integrations',
    ha='center',fontsize=9.5,fontweight='bold',color=C_RDD,z=5)
em=[(1.0,1.95,3.3,1.2,'Firebase Auth',
     ['User identity & passwords','ID token verification','Password reset / email verify'],C_RDD),
    (4.5,1.95,3.3,1.2,'Cloudinary CDN',
     ['Site & monitoring photos','Before/after report images','Secure cloud image storage'],C_RDD),
    (8.0,1.95,3.3,1.2,'Esri World Imagery',
     ['Satellite basemap tiles','World Boundaries & Labels','No API key required'],C_RDD),
    (11.5,1.95,3.3,1.2,'FCM — Push Notifications',
     ['Event & report alerts','New planting event alerts','Mobile & web support'],C_RDD),
    (15.0,1.95,2.9,1.2,'Render.com (Production)',
     ['PostgreSQL hosted DB','Laravel API deployment','Continuous deployment'],C_RDD)]
for x,y,w,h,title,lines,ec in em:
    module(ax2,x,y,w,h,title,lines,fc='white',ec=ec,tc=ec)

# Inter-layer arrows
arrow(ax2,4.5,9.9,4.5,9.72,C_BLU,lw=1.5)
arrow(ax2,5.0,9.72,5.0,9.9,C_GRN,lw=1.5)
txt(ax2,2.8,9.78,'HTTPS REST',fontsize=7.5,color=C_BLU,z=6)
arrow(ax2,6.5,7.3,6.5,7.12,C_PRP,lw=1.5)
arrow(ax2,7.0,7.12,7.0,7.3,C_PRP,lw=1.5)
txt(ax2,5.1,7.18,'POST /analyze',fontsize=7.5,color=C_PRP,z=6)
arrow(ax2,9.0,7.3,9.0,5.3,C_AMB,lw=1.5)
arrow(ax2,9.5,5.3,9.5,7.3,C_AMB,lw=1.5)
txt(ax2,7.5,6.3,'Eloquent ORM',fontsize=7.5,color=C_AMB,z=6)
arrow(ax2,12.0,7.3,4.5,3.45,C_RDD,lw=1.3,cs='arc3,rad=-0.15')
txt(ax2,7.5,5.25,'Firebase · Cloudinary · FCM',fontsize=7.5,color=C_RDD,z=6)

# Software legend
rbox(ax2,0.2,0.15,17.7,1.45,fc='white',ec='#90a4ae',lw=1.5,r=0.2,z=5)
txt(ax2,9.0,1.42,'LEGEND  —  Software Layers',ha='center',
    fontsize=9.5,fontweight='bold',color='#333',z=6)
leg_sw=[(0.5,C_GRN,'#c8e6c9','Presentation Layer — Next.js Frontend'),
        (4.0,C_BLU,'#bbdefb','Application Layer — Laravel 11 API'),
        (7.5,C_PRP,'#e1bee7','ML Service — Python / TensorFlow'),
        (11.0,C_AMB,'#fff9c4','Data Layer — SQLite / PostgreSQL'),
        (14.5,C_RDD,'#fce4ec','External Services')]
for x,ec,fc,label in leg_sw:
    rbox(ax2,x,0.28,0.4,0.4,fc=fc,ec=ec,lw=1.5,r=0.08,z=6)
    txt(ax2,x+0.55,0.49,label,va='center',fontsize=7.8,color='#333',z=6)

# ════════════════════════════════════════════════════════════════════════════
# SAVE
# ════════════════════════════════════════════════════════════════════════════
out = r'C:\Users\Kheyse\Desktop\BakaWatch-main\BakaWatch-main\COASTAL WATCH\bakawatch-interface-diagrams.png'
plt.savefig(out, dpi=180, bbox_inches='tight', facecolor='white')
print('Saved:', out)
