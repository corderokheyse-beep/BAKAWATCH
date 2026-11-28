"""
BAKAWATCH DFD — Level 0 (Context) + Level 1 (Diagram 0)
White background. NO DENR/LGU entity. Clean readable lines.
"""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch
import numpy as np

fig = plt.figure(figsize=(20, 30))
fig.patch.set_facecolor('white')

ax0 = fig.add_axes([0.03, 0.515, 0.94, 0.47])
ax1 = fig.add_axes([0.03, 0.01,  0.94, 0.49])

for ax in [ax0, ax1]:
    ax.set_facecolor('white')
    ax.axis('off')

ax0.set_xlim(0, 18); ax0.set_ylim(0, 12)
ax1.set_xlim(0, 18); ax1.set_ylim(0, 13)

BLU = '#1565c0'; GRN = '#2e7d32'; AMB = '#e65100'
PUR = '#6a1b9a'; RED = '#c62828'; GRY = '#546e7a'
TEAL= '#1a4731'
EC  = '#e8f5e9'; PC  = '#e3f2fd'; SC  = '#fff8e1'

# ── helpers ──────────────────────────────────────────────────────────────────
def rb(ax,x,y,w,h,fc='white',ec='#aaa',lw=1.5,r=0.25,z=3):
    ax.add_patch(FancyBboxPatch((x,y),w,h,
        boxstyle=f"round,pad=0,rounding_size={r}",fc=fc,ec=ec,lw=lw,zorder=z))

def t(ax,x,y,s,z=6,**k): ax.text(x,y,s,zorder=z,**k)

def ar(ax,x1,y1,x2,y2,c,lw=1.8,cs='arc3,rad=0'):
    ax.annotate('',xy=(x2,y2),xytext=(x1,y1),
        arrowprops=dict(arrowstyle='->',color=c,lw=lw,
                        connectionstyle=cs,shrinkA=5,shrinkB=5),zorder=5)

def fl(ax,x,y,s,c=GRY,fs=7.4):
    ax.text(x,y,s,ha='center',va='center',fontsize=fs,color=c,style='italic',
        bbox=dict(boxstyle='round,pad=0.18',fc='white',ec='none',alpha=0.92),zorder=7)

def ext(ax,cx,cy,w,h,lbl,sub='',z=4):
    rb(ax,cx-w/2-.1,cy-h/2-.1,w+.2,h+.2,fc='none',ec=GRN,lw=2.5,r=0.14,z=z)
    rb(ax,cx-w/2,  cy-h/2,    w,  h,  fc=EC,  ec=GRN,lw=1.5,r=0.12,z=z+1)
    t(ax,cx,cy+(.15 if sub else 0),lbl,ha='center',va='center',
      fontsize=10,fontweight='bold',color=GRN,z=z+2)
    if sub:
        t(ax,cx,cy-.22,sub,ha='center',va='center',
          fontsize=7.6,color='#555',style='italic',z=z+2)

def circ(ax,cx,cy,r,lbl,sub='',z=4):
    ax.add_patch(plt.Circle((cx,cy),r,fc=PC,ec=BLU,lw=3,zorder=z))
    ax.add_patch(plt.Circle((cx,cy),r*.96,fc='none',ec=BLU,lw=1,zorder=z+1))
    t(ax,cx,cy+(.2 if sub else 0),lbl,ha='center',va='center',
      fontsize=12,fontweight='bold',color=BLU,z=z+2)
    if sub:
        t(ax,cx,cy-.3,sub,ha='center',va='center',fontsize=9,color='#444',z=z+2)

def pbox(ax,cx,cy,w,h,num,lbl,lines=None,z=4):
    rb(ax,cx-w/2,cy-h/2,w,h,fc=PC,ec=BLU,lw=2,r=0.22,z=z)
    ax.add_patch(plt.Circle((cx-w/2+.32,cy+h/2-.3),.24,
                 fc=BLU,ec='white',lw=1.5,zorder=z+2))
    t(ax,cx-w/2+.32,cy+h/2-.3,num,ha='center',va='center',
      fontsize=8.5,fontweight='bold',color='white',z=z+3)
    t(ax,cx,cy+(.18 if lines else 0),lbl,ha='center',va='center',
      fontsize=9.5,fontweight='bold',color=BLU,z=z+2)
    if lines:
        for i,l in enumerate(lines):
            t(ax,cx,cy-.04-i*.23,l,ha='center',va='center',
              fontsize=7.4,color='#333',z=z+2)

def ds(ax,x,y,w,h,num,lbl,z=4):
    rb(ax,x,y,w,h,fc=SC,ec=AMB,lw=1.8,r=0.08,z=z)
    ax.add_patch(mpatches.Rectangle((x,y),.5,h,fc='#ffe0b2',ec=AMB,lw=1.8,zorder=z+1))
    t(ax,x+.25,y+h/2,num,ha='center',va='center',
      fontsize=8.5,fontweight='bold',color=AMB,z=z+2)
    t(ax,x+.5+(w-.5)/2,y+h/2,lbl,ha='center',va='center',
      fontsize=8.5,fontweight='bold',color=GRY,z=z+2)

# ════════════════════════════════════════════════════════════════════════════
# LEVEL 0 — CONTEXT DIAGRAM
# ════════════════════════════════════════════════════════════════════════════
t(ax0,9,11.65,'BAKAWATCH — Mangrove Monitoring & Restoration System',
  ha='center',fontsize=15,fontweight='bold',color=TEAL)
t(ax0,9,11.38,'Context Diagram  /  Level 0 DFD',
  ha='center',fontsize=10,color='#555',style='italic')

# Central process
circ(ax0,9,5.8,2.0,'BAKAWATCH','Mangrove Monitoring System')

# External entities — 3 LEFT, 3 RIGHT (NO DENR)
ext(ax0, 2.0,10.0, 3.2,1.0,'MENRO Admin',  'Municipal Environment Officer')
ext(ax0, 2.0, 5.8, 3.2,1.0,'Bantay Bakawan','Field Worker / Monitor')
ext(ax0, 2.0, 1.6, 3.2,1.0,'Participant',  'Volunteer / Community')

ext(ax0,16.0, 9.0, 3.2,1.0,'Firebase Auth','Authentication Service')
ext(ax0,16.0, 5.8, 3.2,1.0,'Cloudinary CDN','Image Storage Service')
ext(ax0,16.0, 2.6, 3.2,1.0,'FCM',          'Push Notification Service')

# MENRO Admin ↔ system
ar(ax0, 3.6,10.3, 7.1, 7.4, BLU, lw=2.0, cs='arc3,rad=0.0')
fl(ax0, 5.0, 9.2, 'Review reports, manage events,\nmanage sites, generate reports', BLU)
ar(ax0, 7.1, 7.0, 3.6, 9.8, GRN, lw=2.0, cs='arc3,rad=0.0')
fl(ax0, 4.6, 8.0, 'Dashboards, analytics,\nPDF reports, map data', GRN)

# Bantay Bakawan ↔ system
ar(ax0, 3.6, 6.0, 7.0, 6.0, BLU, lw=2.0)
fl(ax0, 5.3, 6.4, 'Plantation records, GPS coords,\nmonitoring data, photos', BLU)
ar(ax0, 7.0, 5.6, 3.6, 5.6, GRN, lw=2.0)
fl(ax0, 5.3, 5.2, 'Confirmation, site info,\nsurvival analytics', GRN)

# Participant ↔ system
ar(ax0, 3.6, 2.0, 7.1, 4.4, BLU, lw=2.0, cs='arc3,rad=0.0')
fl(ax0, 5.0, 2.9, 'Event registration,\nevent requests', BLU)
ar(ax0, 7.1, 4.0, 3.6, 1.8, GRN, lw=2.0, cs='arc3,rad=0.0')
fl(ax0, 4.6, 2.5, 'Event details,\napproval status', GRN)

# Firebase Auth ↔ system
ar(ax0,14.4, 8.8,10.9, 7.2, PUR, lw=2.0, cs='arc3,rad=0.0')
fl(ax0,13.0, 8.3, 'Verified token,\nSanctum session', PUR)
ar(ax0,10.9, 6.8,14.4, 8.5, PUR, lw=2.0, cs='arc3,rad=0.0')
fl(ax0,13.4, 7.4, 'ID token,\nuser credentials', PUR)

# Cloudinary ↔ system
ar(ax0,14.4, 5.6,11.0, 5.6, AMB, lw=2.0)
fl(ax0,12.7, 6.0, 'Image URLs,\nCDN delivery', AMB)
ar(ax0,11.0, 5.3,14.4, 5.3, AMB, lw=2.0)
fl(ax0,12.7, 4.9, 'Site photos,\nmonitoring images', AMB)

# FCM ↔ system
ar(ax0,14.4, 2.4,10.9, 4.4, RED, lw=2.0, cs='arc3,rad=0.0')
fl(ax0,13.0, 3.1, 'Notification\ndelivery', RED)
ar(ax0,10.9, 4.0,14.4, 2.7, RED, lw=2.0, cs='arc3,rad=0.0')
fl(ax0,13.4, 3.6, 'Push notification\ntrigger', RED)

# Legend
rb(ax0,.2,.15,8.5,1.4,fc='white',ec='#90a4ae',lw=1.3,r=0.2,z=5)
t(ax0,4.45,1.38,'LEGEND',ha='center',fontsize=9.5,fontweight='bold',color='#333')
items0=[(BLU,'Input flow into system'),(GRN,'Output flow from system'),
        (PUR,'Authentication flow'),(AMB,'Image / media flow'),(RED,'Notification flow')]
for i,(c,lb) in enumerate(items0):
    lx=.5+(i%3)*2.75; ly=1.05-(i//3)*.4
    ax0.plot([lx,lx+.4],[ly,ly],color=c,lw=2.0,zorder=6)
    ax0.annotate('',xy=(lx+.4,ly),xytext=(lx+.26,ly),
        arrowprops=dict(arrowstyle='->',color=c,lw=1.5),zorder=6)
    t(ax0,lx+.5,ly,lb,va='center',fontsize=7.6,color='#333')

ax0.axhline(0.0,color='#b0bec5',lw=1.5,linestyle='--',zorder=2)

# ════════════════════════════════════════════════════════════════════════════
# DIAGRAM 0 — LEVEL 1 DFD
# ════════════════════════════════════════════════════════════════════════════
t(ax1,9,12.65,'BAKAWATCH — Mangrove Monitoring & Restoration System',
  ha='center',fontsize=15,fontweight='bold',color=TEAL)
t(ax1,9,12.38,'Diagram 0  /  Level 1 DFD — System Processes',
  ha='center',fontsize=10,color='#555',style='italic')

# External entities — 3 LEFT, 3 RIGHT (NO DENR)
ext(ax1, 1.4,11.2, 2.3,.85,'MENRO Admin')
ext(ax1, 1.4, 7.2, 2.3,.85,'Bantay Bakawan')
ext(ax1, 1.4, 3.2, 2.3,.85,'Participant')
ext(ax1,16.6,11.2, 2.3,.85,'Firebase Auth')
ext(ax1,16.6, 8.2, 2.3,.85,'Cloudinary')
ext(ax1,16.6, 5.2, 2.3,.85,'FCM / Notify')

# Data stores — top
ds(ax1, 2.8,12.2, 3.7,.5,'D1','Users & Auth')
ds(ax1, 7.2,12.2, 3.7,.5,'D2','Sites & Areas')
ds(ax1,11.6,12.2, 3.7,.5,'D3','Reports & Events')

# Data stores — bottom
ds(ax1, 2.8, .4, 3.7,.5,'D4','Plantation Records')
ds(ax1, 7.2, .4, 3.7,.5,'D5','Seedling Inventory')
ds(ax1,11.6, .4, 3.7,.5,'D6','Analytics & Logs')

# Processes — Row 1 (top)
pbox(ax1, 5.0,10.5, 3.0,1.6,'P1','Authenticate\nUser',
     ['Verify Firebase token','Issue Sanctum token','Check role & status'])
pbox(ax1,10.0,10.5, 3.0,1.6,'P2','Manage\nSites',
     ['Create / update sites','Draw boundary areas','Assign species & bantay'])

# Processes — Row 2 (middle)
pbox(ax1, 5.0, 7.2, 3.0,1.6,'P3','Record\nPlantation',
     ['Validate GPS & data','Trigger ML analysis','Store plantation record'])
pbox(ax1,10.0, 7.2, 3.0,1.6,'P4','Process\nThreat Report',
     ['Save report (Pending)','Notify MENRO Admin','Review & update status'])
pbox(ax1,15.0, 7.2, 2.6,1.6,'P5','Classify\nSpecies (ML)',
     ['Receive image','Run TensorFlow model','Return species + confidence'])

# Processes — Row 3 (bottom)
pbox(ax1, 5.0, 4.0, 3.0,1.6,'P6','Manage\nPlanting Events',
     ['Create / approve events','Handle registrations','Notify participants'])
pbox(ax1,10.0, 4.0, 3.0,1.6,'P7','Manage\nInventory',
     ['Add seedling entries','Record movements','Track daily/weekly/monthly'])
pbox(ax1,15.0, 4.0, 2.6,1.6,'P8','Generate\nReports',
     ['Aggregate site data','Build survival/growth stats','Export PDF / CSV'])

# ── DATA FLOWS — carefully routed, no crossing ──────────────────────────────

# MENRO Admin → P1  (login)
ar(ax1, 2.55,11.3, 3.5,10.9, BLU,lw=1.6)
fl(ax1, 2.9,11.1,'Login credentials',BLU,fs=7.2)

# MENRO Admin → P2  (site mgmt)
ar(ax1, 2.55,11.1, 8.5,11.0, BLU,lw=1.6,cs='arc3,rad=-0.08')
fl(ax1, 5.8,11.6,'Site data, boundary updates',BLU,fs=7.2)

# MENRO Admin → P4  (review decision — goes down then right)
ar(ax1, 2.55,10.9, 8.5, 7.9, BLU,lw=1.6,cs='arc3,rad=0.12')
fl(ax1, 4.3, 9.6,'Review decision',BLU,fs=7.2)

# P1 → D1
ar(ax1, 5.0,11.3, 4.65,12.7, GRY,lw=1.4)
fl(ax1, 4.3,12.1,'Store / fetch user',GRY,fs=7.0)

# P2 → D2
ar(ax1,10.0,11.3, 9.05,12.7, GRY,lw=1.4)
fl(ax1, 9.0,12.1,'Store / fetch site',GRY,fs=7.0)

# P1 → Firebase Auth
ar(ax1, 6.5,11.3,15.5,11.3, PUR,lw=1.6)
fl(ax1,11.5,11.6,'Firebase token request',PUR,fs=7.2)
# Firebase Auth → P1
ar(ax1,15.5,11.0, 6.5,11.0, PUR,lw=1.6)
fl(ax1,11.5,10.7,'Verified ID token',PUR,fs=7.2)

# Bantay Bakawan → P3  (plantation)
ar(ax1, 2.55, 7.3, 3.5, 7.5, BLU,lw=1.6)
fl(ax1, 2.8, 7.6,'GPS, photo, species',BLU,fs=7.2)

# Bantay Bakawan → P4  (threat)
ar(ax1, 2.55, 7.0, 8.5, 7.3, BLU,lw=1.6,cs='arc3,rad=-0.06')
fl(ax1, 5.5, 6.8,'Threat details, photo',BLU,fs=7.2)

# P3 → P5  image upload (straight horizontal)
ar(ax1, 6.5, 7.5,13.7, 7.8, AMB,lw=1.6)
fl(ax1,10.1, 8.1,'Image upload → ML classification',AMB,fs=7.2)

# P5 → P3  result
ar(ax1,13.7, 7.3, 6.5, 7.1, GRN,lw=1.6)
fl(ax1,10.1, 6.8,'Species + confidence score',GRN,fs=7.2)

# P4 → Cloudinary  (upload)
ar(ax1,11.5, 7.5,15.5, 8.0, AMB,lw=1.5,cs='arc3,rad=0.1')
fl(ax1,13.8, 8.0,'Upload threat photo',AMB,fs=7.0)

# Cloudinary → P5  (URL)
ar(ax1,15.5, 8.0,16.1, 7.8, AMB,lw=1.0)  # tiny connector
ar(ax1,15.5, 7.9,16.3, 7.5, AMB,lw=1.5)
fl(ax1,16.3, 7.3,'Image URL',AMB,fs=7.0)

# P4 → D3
ar(ax1,11.5, 7.9,13.6,12.7, GRY,lw=1.4,cs='arc3,rad=0.18')
fl(ax1,13.5,10.5,'Store / fetch report',GRY,fs=7.0)

# P3 → D4  (straight down)
ar(ax1, 5.0, 6.4, 4.65, .9, GRY,lw=1.4)
fl(ax1, 4.1, 3.7,'Store plantation record',GRY,fs=7.0)

# Participant → P6
ar(ax1, 2.55, 3.3, 3.5, 4.2, BLU,lw=1.6)
fl(ax1, 2.8, 3.9,'Event registration',BLU,fs=7.2)

# P6 → Participant
ar(ax1, 3.5, 3.9, 2.55, 3.1, GRN,lw=1.6)
fl(ax1, 2.8, 3.4,'Approval status',GRN,fs=7.2)

# P6 → D3  (store event / registration)
ar(ax1, 6.5, 5.1,13.6,12.7, GRY,lw=1.3,cs='arc3,rad=0.22')
fl(ax1,10.8, 9.2,'Store event / registration',GRY,fs=7.0)

# FCM → P4  (notification trigger)
ar(ax1,15.5, 5.0,11.5, 6.4, RED,lw=1.5,cs='arc3,rad=-0.1')
fl(ax1,14.0, 5.5,'Push notification trigger',RED,fs=7.0)

# FCM → P6
ar(ax1,15.5, 4.9, 6.5, 4.5, RED,lw=1.5,cs='arc3,rad=-0.08')
fl(ax1,11.5, 4.3,'Notify participants',RED,fs=7.0)

# P7 → D5
ar(ax1,10.0, 3.2, 9.05, .9, GRY,lw=1.4)
fl(ax1, 9.0, 2.0,'Store / fetch inventory',GRY,fs=7.0)

# P8 → D6
ar(ax1,15.0, 3.2,13.6,  .9, GRY,lw=1.4)
fl(ax1,14.3, 2.0,'Store / fetch analytics',GRY,fs=7.0)

# P8 reads D4, D5
ar(ax1, 6.5,  .65,13.7, 3.2, GRY,lw=1.3,cs='arc3,rad=-0.12')
fl(ax1,10.5, 1.6,'Read records for report',GRY,fs=7.0)

# ── Legend ───────────────────────────────────────────────────────────────────
rb(ax1,.2,1.5,3.6,1.1,fc='white',ec='#90a4ae',lw=1.3,r=0.2,z=5)
t(ax1,2.0,2.42,'LEGEND',ha='center',fontsize=9,fontweight='bold',color='#333')
items1=[(BLU,'Input flow'),(GRN,'Output flow'),
        (PUR,'Auth flow'),(AMB,'Image flow'),(RED,'Notification')]
for i,(c,lb) in enumerate(items1):
    lx=.4+(i%3)*1.15; ly=2.1-(i//3)*.38
    ax1.plot([lx,lx+.3],[ly,ly],color=c,lw=1.9,zorder=6)
    ax1.annotate('',xy=(lx+.3,ly),xytext=(lx+.18,ly),
        arrowprops=dict(arrowstyle='->',color=c,lw=1.4),zorder=6)
    t(ax1,lx+.38,ly,lb,va='center',fontsize=6.8,color='#333')

# ── SAVE ─────────────────────────────────────────────────────────────────────
out = r'C:\Users\Kheyse\Desktop\BakaWatch-main\BakaWatch-main\COASTAL WATCH\dfd-diagrams.png'
plt.savefig(out, dpi=180, bbox_inches='tight', facecolor='white')
print('Saved:', out)
