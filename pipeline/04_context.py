"""For every building: which road it faces, what shop is really there, what land it stands on."""
import numpy as np, shapely, pickle, pyarrow.parquet as pq, collections, time
from concurrent.futures import ProcessPoolExecutor
from geo import *
t0=time.time()
CATS={ # basic_category -> sign type
1:'restaurant casual_eatery fast_food_restaurant food_service',2:'cafe coffee_shop smoothie_juice_bar non_alcoholic_beverage_venue bakery dessert_shop',
3:'shopping food_and_beverage_store specialty_store warehouse_club_store wholesaler convenience_store grocery_store supermarket',4:'fashion_and_apparel_store arts_crafts_and_hobby_store',
5:'electronics_store telecommunications_service books_music_and_video_store printing_service',6:'pharmacy_and_drug_store dental_clinic diagnostics_imaging_or_lab_service health_care specialized_health_care outpatient_care_facility vision_or_eye_care_clinic pediatric_clinic reproductive_perinatal_and_womens_care physical_medicine_and_rehabilitation complementary_and_alternative_medicine medical_service doctor',
7:'hospital surgery emergency_room',8:'bank_or_credit_union atm financial_service',9:'real_estate_service condominium',10:'personal_or_beauty_service wellness_service astrological_advising personal_care_and_beauty_store psychic_advising laundry_service',
11:'gym fitness_studio sport_or_fitness_facility sporting_goods_store',12:'bar music_venue nightclub liquor_store',13:'hardware_home_and_garden_store home_service building_or_construction_service manufacturer supplier_or_distributor',
14:'vehicle_parts_store automotive_service auto_dealer vehicle_dealer vehicle_service',15:'gas_station',16:'place_of_learning education specialty_school preschool college_university tutoring_service educational_service high_school elementary_school middle_school',
17:'hindu_place_of_worship',18:'christian_place_of_worship',19:'muslim_place_of_worship',20:'hotel lodging resort bed_and_breakfast',21:'professional_service corporate_or_business_office technical_service b2b_office_and_professional_service design_service media_service b2b_service attorney_or_law_firm legal_service',
22:'shopping_mall movie_theater department_store',23:'travel_service shipping_or_delivery_service travel_and_transportation taxi_or_ride_share_service b2b_transportation_and_storage_service storage_facility',
24:'flowers_and_gifts_store toys_and_games_store jewelry_store',25:'animal_or_pet_service animal_and_pet_store',26:'police_station government_office community_and_government civic_organization post_office fire_station',27:'event_or_party_service family_service rental_service'}
C2={k:i for i,s in CATS.items() for k in s.split()}
_g=None;_L=None;_T=None
def near(a):
    lo,hi=a
    G=shapely.from_wkb(np.load(W+'bwkb.npy',allow_pickle=True)[lo:hi])
    R=pickle.load(open(W+'roads.pkl','rb'))['E']
    sel=[k for k,e in enumerate(R) if e[0]<=9 and e[3]<=0 and not e[2]&3]
    L=shapely.linestrings(np.concatenate([e*[1,-1] for e in (R[k][6] for k in sel)]),indices=np.concatenate([np.full(len(R[k][6]),i) for i,k in enumerate(sel)]))
    T=shapely.STRtree(L)
    (gi,li),d=T.query_nearest(G,max_distance=60,return_distance=True,all_matches=False)
    c=shapely.centroid(G[gi]); s=shapely.shortest_line(c,L[li]); q=shapely.get_coordinates(s).reshape(-1,2,2); v=q[:,1]-q[:,0]
    out=np.full((hi-lo,3),-1.0,np.float32); k=np.array(sel)[li]
    out[gi,0]=k; out[gi,1]=d; out[gi,2]=np.arctan2(-v[:,1],v[:,0])
    return lo,out
if __name__=='__main__':
    N=1476072; n=8; e=np.linspace(0,N,n+1).astype(int)
    rd=np.zeros((N,3),np.float32)
    with ProcessPoolExecutor(4) as ex:
        for lo,o in ex.map(near,list(zip(e[:-1],e[1:]))): rd[lo:lo+len(o)]=o
    np.save(W+'broad.npy',rd); print('faces a road',(rd[:,0]>=0).mean().round(3),'dist',np.quantile(rd[rd[:,0]>=0,1],[.1,.5,.9]).round(1),round(time.time()-t0,1))
    G=shapely.from_wkb(np.load(W+'bwkb.npy',allow_pickle=True)); T=shapely.STRtree(G)
    # shops
    p=pq.read_table(D+'place.parquet',columns=['geometry','confidence','basic_category','names']).to_pandas()
    c=shapely.get_coordinates(shapely.from_wkb(p.geometry.values)); x,z=xz(c[:,0],c[:,1]); pt=shapely.points(x,-z)
    ty=np.array([C2.get(k,0) for k in p.basic_category]); ok=(ty>0)&(p.confidence.values>0.3)
    (pi,bi)=T.query_nearest(pt[ok],max_distance=14,all_matches=False); ty=ty[ok][pi]
    shop=np.zeros((N,3),np.uint8); nsh=np.zeros(N,np.uint8)
    for b,k in zip(bi,ty):
        m=nsh[b]
        if m<3 and k not in shop[b]: shop[b,m]=k; nsh[b]+=1
    np.save(W+'bshop.npy',shop); print('buildings with a real business',(nsh>0).sum(),collections.Counter(shop[:,0].tolist()).most_common(12),round(time.time()-t0,1))
    # land use
    LU={}; lu=pq.read_table(D+'land_use.parquet',columns=['geometry','class','names']).to_pandas()
    CLS={'commercial':1,'retail':1,'industrial':2,'works':2,'construction':3,'hospital':4,'school':5,'college':5,'university':5,'military':6,'religious':7,'residential':8,'railway':9,'park':10,'garden':10}
    code=np.array([CLS.get(k,0) for k in lu['class']]); s=code>0
    A=shapely.from_wkb(lu.geometry.values[s]); cc=shapely.get_coordinates(A); x,z=xz(cc[:,0],cc[:,1]); A=shapely.set_coordinates(A,np.stack([x,-z],1)); A=shapely.make_valid(A); ar=shapely.area(A); code=code[s]
    cen=shapely.centroid(G); (ci,ai)=shapely.STRtree(A).query(cen,predicate='within'); o=np.argsort(-ar[ai]); land=np.zeros(N,np.uint8); land[ci[o]]=code[ai[o]]
    np.save(W+'bland.npy',land); print('land',collections.Counter(land.tolist()),round(time.time()-t0,1))
