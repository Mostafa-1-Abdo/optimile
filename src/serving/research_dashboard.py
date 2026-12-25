"""OptiMile V2 local research dashboard; does not load V1 trained models."""
from __future__ import annotations

import hashlib
import json
import math
import sys
import tempfile
from pathlib import Path

import altair as alt
import pandas as pd
import streamlit as st

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.localization.audit import audit_manifests
from src.localization.bulk import iter_bulk_csv
from src.localization.depots import load_depots
from src.localization.road_network import build_osrm_matrix
from src.localization.schema import Depot, Stop, RouteManifest, TravelMatrix, finite, identifier
from src.routing.benchmark import benchmark_route
from src.routing.fleet_benchmark import compare_fleet
from src.routing.impact import estimate_impact
from src.routing.schedule import evaluate_schedule
from src.routing.time_windows import solve_time_windows

FIXTURES = ROOT / 'examples/localization'
PALETTE = ['#16c4b2', '#5b8ff9', '#f7b955', '#b18cf2', '#fa7384', '#43a878']


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def upload_json(file):
    if len(file.getvalue()) > 16 * 1024 * 1024:
        raise ValueError('JSON exceeds the dashboard limit; use the CLI for larger inputs.')
    return json.loads(file.getvalue().decode('utf-8-sig'))


def digest(*values):
    return hashlib.sha256(json.dumps(values, sort_keys=True, allow_nan=False).encode()).hexdigest()


def load_demo(which):
    if which == 'Fleet playground demo':
        # Deliberately fictional coordinates/costs. This is a visual workflow
        # demonstration, not an Egyptian road network or a company dataset.
        locations=[(-.018,-.014),(-.020,-.021),(-.012,-.023),(.016,-.014),(.021,-.018),(.015,-.024),(.002,.021),(-.006,.023),(.008,.018)]
        depot=Depot('DEMO',0,0,'fictional playground','D')
        stops=tuple(Stop(f'P{i+1:02d}',lat,lng,packages=2,volume_cm3=80000,max_pkg_volume_cm3=40000,
                         planned_service_seconds=180+30*(i%3),has_time_window=True,
                         tw_start_h=0.1*(i%3),tw_end_h=1.5+0.25*(i%3)) for i,(lat,lng) in enumerate(locations))
        manifest=RouteManifest('fictional-playground',depot,stops,'fixture','Fictional UI playground; no road or delivery records')
        coords=[(0,0),*locations]
        values=[[0 if i==j else 60+18000*math.hypot(a[0]-b[0],a[1]-b[1])+10*((i+2*j)%4) for j,b in enumerate(coords)] for i,a in enumerate(coords)]
        matrix=TravelMatrix(manifest.node_ids,values,'fixture','Artificial geometry-based test costs; not OSRM or measured')
        return manifest,matrix,[{'vehicle_id':'Van 01','capacity_cm3':350000},{'vehicle_id':'Van 02','capacity_cm3':300000},{'vehicle_id':'Van 03','capacity_cm3':280000}]
    if which == 'Fleet demo':
        folder = FIXTURES / 'fleet_fixture'
        return (RouteManifest.from_dict(read_json(folder/'manifest.json')),
                TravelMatrix.from_dict(read_json(folder/'matrix.json')),
                read_json(folder/'vehicles.json'))
    return (RouteManifest.from_dict(read_json(FIXTURES/'fixture_route.json')),
            TravelMatrix.from_dict(read_json(FIXTURES/'fixture_matrix.json')), None)


def validate_vehicles(data):
    if not isinstance(data,list) or not 1 <= len(data) <= 50:
        raise ValueError('Fleet JSON must contain 1–50 vehicle objects.')
    ids=[];result=[]
    for row in data:
        if not isinstance(row,dict) or set(row)!={'vehicle_id','capacity_cm3'}:
            raise ValueError('Each vehicle requires vehicle_id and capacity_cm3.')
        v=identifier(row['vehicle_id'],'vehicle_id'); ids.append(v)
        result.append({'vehicle_id':v,'capacity_cm3':finite(row['capacity_cm3'],'capacity_cm3',minimum=1,maximum=2**55)})
    if len(set(ids))!=len(ids): raise ValueError('Duplicate vehicle IDs.')
    return result


def json_download(label, data, name, key):
    st.download_button(label, json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False),
                       file_name=name, mime='application/json', key=key)


def duration(seconds):
    if seconds is None:
        return 'Unknown'
    return f'{seconds/3600:.2f} h' if seconds >= 3600 else (f'{seconds/60:.1f} min' if seconds >= 60 else f'{seconds:.0f} s')


def route_chart(manifest, routes, title):
    coords = {manifest.depot.node_id:(manifest.depot.lng,manifest.depot.lat)}
    coords.update({s.stop_id:(s.lng,s.lat) for s in manifest.stops})
    rows=[]
    for label, sequence in routes:
        for i,node in enumerate(sequence):
            lng,lat=coords[node]
            rows.append({'Route':str(label),'Order':i,'Stop':node,'Longitude':lng,'Latitude':lat})
    df=pd.DataFrame(rows)
    if df.empty:
        st.info('No feasible route to visualize.')
        return
    base=alt.Chart(df).encode(x=alt.X('Longitude:Q',scale=alt.Scale(zero=False)),
                             y=alt.Y('Latitude:Q',scale=alt.Scale(zero=False)),
                             color=alt.Color('Route:N',scale=alt.Scale(range=PALETTE),legend=alt.Legend(orient='bottom')),
                             tooltip=['Route:N','Order:Q','Stop:N','Longitude:Q','Latitude:Q'])
    path=base.mark_line(strokeWidth=3,opacity=.8).encode(order='Order:Q',detail='Route:N')
    points=base.mark_circle(size=100,opacity=.95,stroke='white',strokeWidth=1)
    labels=base.mark_text(dy=-12,fontSize=10, fontWeight='bold').encode(text='Stop:N')
    st.altair_chart((path+points+labels).properties(height=345,title=title).interactive(),width='stretch')
    st.caption('Coordinate schematic: connecting lines show visit order, not actual road geometry. No third-party map tiles or coordinates are sent.')


def metric_bar(rows, x, y, color):
    chart=alt.Chart(pd.DataFrame(rows)).mark_bar(cornerRadiusEnd=5).encode(
        x=alt.X(x+':Q'),y=alt.Y(y+':N',sort='-x'),color=alt.Color(color+':N',scale=alt.Scale(range=PALETTE),legend=None),tooltip=list(rows[0]))
    st.altair_chart(chart.properties(height=210),width='stretch')


def schedule_table(schedule):
    if not schedule:
        st.info('No complete schedule is available for these inputs.')
        return
    c=st.columns(3)
    c[0].metric('Completion',duration(schedule['completion_seconds']))
    c[1].metric('Waiting',duration(schedule['total_wait_seconds']))
    c[2].metric('Known late stops',schedule['known_late_stop_count'])
    if schedule['window_feasible'] is True: st.success('Every known service-start window is met under these assumptions.')
    elif schedule['window_feasible'] is False: st.warning('This sequence violates at least one known window.')
    else: st.info('Feasibility is unknown: missing window or service data.')
    data=[]
    for row in schedule['stops']:
        data.append({'Stop':row['stop_id'],'Arrival (min)':None if row['arrival_seconds'] is None else row['arrival_seconds']/60,
                     'Wait (min)':None if row['wait_seconds'] is None else row['wait_seconds']/60,
                     'Service (min)':None if row['service_seconds'] is None else row['service_seconds']/60,
                     'Late (min)':None if row['lateness_seconds'] is None else row['lateness_seconds']/60,
                     'Window':row['window_status'],'Service source':row['service_source']})
    known=[]
    for row in schedule['stops']:
        if all(row[k] is not None for k in ('arrival_seconds','service_start_seconds','departure_seconds')):
            for phase,start,end in [('Waiting',row['arrival_seconds'],row['service_start_seconds']),('Service',row['service_start_seconds'],row['departure_seconds'])]:
                if end>start: known.append({'Stop':row['stop_id'],'Phase':phase,'Start (min)':start/60,'End (min)':end/60})
    if known:
        st.altair_chart(alt.Chart(pd.DataFrame(known)).mark_bar(size=16,cornerRadiusEnd=4).encode(
            x=alt.X('Start (min):Q',title='Minutes from departure'),x2='End (min):Q',
            y=alt.Y('Stop:N',sort=[r['stop_id'] for r in schedule['stops']]),color=alt.Color('Phase:N',scale=alt.Scale(domain=['Waiting','Service'],range=['#f7b955','#16c4b2'])),
            tooltip=['Stop:N','Phase:N','Start (min):Q','End (min):Q']).properties(height=max(125,min(280,len(schedule['stops'])*26))),width='stretch')
    st.dataframe(pd.DataFrame(data),hide_index=True,width='stretch')
    st.caption('Times are relative to route departure. Unknowns remain blank; no hard deadline is inferred.')


def frame(manifest):
    return pd.DataFrame([{'Stop':s.stop_id,'Packages':s.packages,'Volume (cm³)':s.volume_cm3,'Window':('Known' if s.tw_start_h is not None else 'None' if s.has_time_window is False else 'Unknown'),'Planned service (s)':s.planned_service_seconds,'Observed service (s)':s.observed_service_seconds} for s in manifest.stops])


def main():
    st.set_page_config(page_title='OptiMile V2 | Routing Lab',page_icon='◈',layout='wide',initial_sidebar_state='expanded')
    st.markdown('''<style>
    .block-container {max-width: 1440px; padding-top:1.8rem; padding-bottom:2.5rem;}
    .om-hero {padding:1.45rem 1.65rem;border:1px solid #305068;border-radius:20px;background:linear-gradient(125deg,#10293e,#123e4a);color:#f3f9ff;margin-bottom:1.2rem;}
    .om-kicker {letter-spacing:.18em;font-size:.78rem;font-weight:700;color:#66e1d2;}
    .om-title {font-size:2.15rem;font-weight:750;line-height:1.15;margin:.45rem 0;}
    .om-sub {color:#c9e3eb;font-size:.98rem;}
    [data-testid="stMetric"] {border:1px solid rgba(95,140,164,.27);border-radius:14px;padding:14px 16px;min-height:104px;}
    [data-baseweb="tab-list"] {gap: 9px;} [data-baseweb="tab"] {font-weight:650;}
    </style>''',unsafe_allow_html=True)
    st.markdown('<div class="om-hero"><div class="om-kicker">OPTIMILE / V2 / RESEARCH</div><div class="om-title">Route Intelligence Lab</div><div class="om-sub">Plan · Optimize · Compare &nbsp; | &nbsp; Local, artifact-free routing experiments</div></div>',unsafe_allow_html=True)
    with st.sidebar:
        st.subheader('Scenario setup')
        source=st.radio('Data source',['Fleet demo','Fleet playground demo','Single route demo','Upload normalized JSON','Import grouped CSV'])
        with st.expander('Start here | شرح سريع',expanded=True):
            st.markdown('**1. Fleet demo**\n\nجرب توزيع العملاء على العربيات.\n\n**2. Single route**\n\nقارن ترتيب التوصيل وأوقات الوصول.\n\n**3. Data readiness**\n\nشوف البيانات المتوفرة والناقصة.')
        manifest=matrix=vehicles=reference=None
        try:
            if source.endswith('demo'):
                manifest,matrix,vehicles=load_demo(source)
                if source=="Single route demo": reference=TravelMatrix.from_dict(read_json(FIXTURES/"fixture_reference.json"))
            elif source=='Upload normalized JSON':
                file=st.file_uploader('Route manifest JSON',type='json',key='manifest')
                if file: manifest=RouteManifest.from_dict(upload_json(file))
            else:
                csv_file=st.file_uploader('Grouped stop CSV',type='csv',key='bulk')
                depot_file=st.file_uploader('Depot registry JSON',type='json',key='depots')
                label=st.text_input('Approved data source name','Local company pilot')
                if csv_file and depot_file:
                    if len(csv_file.getvalue())>10*1024*1024: raise ValueError('Use the CLI for bulk files over 10 MB.')
                    with tempfile.TemporaryDirectory() as d:
                        p=Path(d); (p/'stops.csv').write_bytes(csv_file.getvalue()); (p/'depots.json').write_bytes(depot_file.getvalue())
                        routes=[]
                        for route in iter_bulk_csv(p/'stops.csv',depots=load_depots(p/'depots.json'),source_kind='company',source_name=label):
                            routes.append(route)
                            if len(routes)>200: raise ValueError('Use the CLI for files with over 200 routes.')
                    if routes:
                        selection=st.selectbox('Select one route',range(len(routes)),format_func=lambda i:routes[i].route_id)
                        manifest=routes[selection]
            if manifest is not None and not source.endswith('demo'):
                mode=st.radio('Travel-time matrix',['Upload matrix JSON','Local OSRM'])
                if mode=='Upload matrix JSON':
                    f=st.file_uploader('Travel matrix',type='json',key='matrix')
                    if f: matrix=TravelMatrix.from_dict(upload_json(f))
                else:
                    endpoint=st.text_input('Loopback OSRM URL','http://127.0.0.1:5000')
                    provenance=st.text_input('Map extract and profile','Local OSM extract / car')
                    osrm_id=digest(manifest.to_dict(),endpoint,provenance)
                    if st.button('Build local road matrix',width='stretch'):
                        with st.spinner('Contacting your local routing service…'):
                            st.session_state['osrm']=(osrm_id,build_osrm_matrix(manifest,endpoint=endpoint,source_name=provenance).to_dict())
                    saved=st.session_state.get('osrm')
                    if saved and saved[0]==osrm_id: matrix=TravelMatrix.from_dict(saved[1])
            if manifest is not None and matrix is not None: matrix=matrix.aligned(manifest.node_ids)
            override=st.file_uploader('Optional fleet capacity JSON',type='json',key='vehicles')
            if override: vehicles=validate_vehicles(upload_json(override))
            elif source.startswith('Fleet') and vehicles:
                with st.expander('Edit vehicle capacities',expanded=False):
                    st.caption('Change the sample vehicle loading capacity in cm³. Re-run to see whether routes change.')
                    vehicles=[{**v,'capacity_cm3':st.number_input(v['vehicle_id']+' capacity (cm³)',min_value=1.0,value=float(v['capacity_cm3']),step=10.0,key=f'capacity_{source}_{i}')} for i,v in enumerate(vehicles)]
            reference_file=st.file_uploader("Optional reference matrix JSON",type="json",key="reference")
            if reference_file: reference=TravelMatrix.from_dict(upload_json(reference_file))
            if reference is not None and manifest is not None: reference=reference.aligned(manifest.node_ids)
        except (ValueError,TypeError,KeyError,OSError,RuntimeError) as exc:
            st.error(f'Input error: {exc}');st.stop()
        st.divider();st.caption('No paid map APIs · No trained model loading · V1 stays untouched')
    if manifest is None or matrix is None:
        st.info('Choose a demo, or upload a valid manifest and matrix to start. See docs/v2-quickstart.md for the schemas.');return
    if source.endswith('demo') or manifest.source_kind=='fixture' or matrix.source_kind=='fixture':
        st.warning('DEMO MODE · Fictional test data; not Egyptian delivery records or measured savings.')
    else:
        st.info('Local experimental results. Matrix source: '+matrix.source_kind+'. Verify provenance before treating any result as real-world evidence.')
    key=digest(manifest.to_dict(),matrix.to_dict(),vehicles,None if reference is None else reference.to_dict())
    if st.session_state.get('dataset_key')!=key:
        for name in ('single','fleet_result','window_result'): st.session_state.pop(name,None)
        st.session_state['dataset_key']=key
    cols=st.columns(4)
    for col,label,value in zip(cols,['Delivery stops','Matrix pairs','Available vehicles','Source'],[len(manifest.stops),len(matrix.node_ids)*(len(matrix.node_ids)-1),len(vehicles) if isinstance(vehicles,list) else '—',matrix.source_kind]):
        col.metric(label,value)
    names = ['Fleet planning','Overview','Single route','Data readiness','Business impact'] if vehicles else ['Single route','Overview','Fleet planning','Data readiness','Business impact']
    tabs=dict(zip(names,st.tabs(names)))
    overview,single,fleet,quality,impact=(tabs[n] for n in ['Overview','Single route','Fleet planning','Data readiness','Business impact'])
    with overview:
        st.subheader('Scenario overview')
        st.caption(f'Depot: {manifest.depot.code} | Route: {manifest.route_id} | Dataset split: {manifest.split}')
        route_chart(manifest,[('Input stop order',manifest.node_ids)],'Delivery points and manifest order')
        st.dataframe(frame(manifest),hide_index=True,width='stretch')
    with single:
        st.subheader('Compare single-vehicle algorithms')
        st.caption('Classical methods only here; original PPO and prediction artifacts remain available in the offline CLI.')
        availability=['input_order','nearest_neighbor','nn_local_search','ortools']+(['exact'] if len(manifest.node_ids)<=12 else [])
        methods=st.multiselect('Methods',availability,default=availability[:3],key='single_methods')
        if st.button('Run single-route benchmark',type='primary',key='single_run'):
            try:
                with st.spinner('Evaluating algorithms…'): st.session_state['single']=benchmark_route(manifest,matrix,reference_matrix=reference,methods=methods,ortools_seconds=1)
            except (ValueError,RuntimeError,ImportError) as exc: st.error(str(exc))
        report=st.session_state.get('single')
        if report:
            rows=[{'Method':r['method'],'Drive seconds':r['objective_drive_seconds'],'Runtime (s)':r['elapsed_seconds']} for r in report['results']]
            metric_bar(rows,'Drive seconds','Method','Method')
            if report['reference_matrix'] is not None:
                delta=report['matrix_difference'];st.subheader('Reference and cascading gap')
                c=st.columns(3);c[0].metric('Matrix MAE (s)',f"{delta['mae_seconds']:.2f}");c[1].metric('Matrix RMSE (s)',f"{delta['rmse_seconds']:.2f}");c[2].metric('Reference source',report['reference_matrix']['source_kind'])
                st.dataframe(pd.DataFrame([{'Method':r['method'],'Reference drive (s)':r['reference_drive_seconds'],'Same-method reference gap (%)':r['reference_gap_pct']} for r in report['results']]),hide_index=True,width='stretch')
                st.caption('Reference costs are supplied costs, not automatically measurements; compare same methods on the same reference.')
            selected=st.selectbox('Inspect route',[r['method'] for r in report['results']]); result=next(r for r in report['results'] if r['method']==selected)
            route_chart(manifest,[(selected,result['sequence'])],'Selected visit order')
            schedule_table(evaluate_schedule(manifest,matrix,result['sequence']))
            json_download('Download benchmark JSON',report,'benchmark.json','single_json')
        st.divider();st.subheader('Hard delivery windows')
        if st.button('Find route with hard windows',key='window_run'):
            try: st.session_state['window_result']=solve_time_windows(manifest,matrix,time_limit_seconds=1)
            except (ValueError,RuntimeError) as exc: st.error(str(exc))
        wr=st.session_state.get('window_result')
        if wr:
            if wr['status']=='feasible': route_chart(manifest,[('Time-window route',wr['sequence'])],'Time-window solution');schedule_table(wr['schedule'])
            else: st.warning(wr['reason'])
    with fleet:
        st.subheader('Multi-vehicle dispatch')
        st.markdown('**1. Set capacities → 2. Optimize → 3. Inspect each vehicle.**')
        st.caption('Same depot, open routes, heterogeneous parcel-volume capacity. Static travel times; no depot return or live traffic.')
        if vehicles is None: st.info('Upload a fleet JSON from the sidebar, or choose the Fleet demo.')
        else:
            st.dataframe(pd.DataFrame(vehicles),hide_index=True,width='stretch')
            cap_only=st.checkbox('Capacity-only comparison (explicitly ignore delivery windows)',value=False)
            run=st.button('Optimize & compare fleet',type='primary',key='fleet_run')
            if run or (source.startswith('Fleet') and 'fleet_result' not in st.session_state):
                try:
                    with st.spinner('Assigning stops and checking constraints…'):
                        st.session_state['fleet_result']=compare_fleet(manifest,matrix,vehicles,capacity_only=cap_only,time_limit_seconds=1)
                except (ValueError,RuntimeError,ImportError,TypeError) as exc: st.error(str(exc))
            fr=st.session_state.get('fleet_result')
            if fr:
                if fr['capacity_only']!=cap_only: st.info('The results below use the previous settings. Re-run to change constraints.')
                res=fr['results'];solver=res['ortools']
                if solver['status']=='feasible':
                    k=st.columns(3);k[0].metric('Vehicles used',solver['used_vehicle_count']);k[1].metric('Total driving',duration(solver['total_drive_seconds']));k[2].metric('Assigned stops',sum(r['delivery_stops'] for r in solver['vehicle_routes']))
                    route_chart(manifest,[(r['vehicle_id'],r['sequence']) for r in solver['vehicle_routes'] if r['used']],'Optimized fleet allocation')
                    table=[{'Vehicle':r['vehicle_id'],'Stops':r['delivery_stops'],'Drive (s)':r['drive_seconds'],'Load (cm³)':r['volume_cm3'],'Capacity (cm³)':r['capacity_cm3'],'Utilization (%)':r['capacity_utilization_pct'],'Order':' → '.join(r['sequence'])} for r in solver['vehicle_routes']]
                    st.dataframe(pd.DataFrame(table),hide_index=True,width='stretch')
                    st.subheader('Capacity utilization')
                    capacity_rows=[{'Vehicle':r['vehicle_id'],'Utilization (%)':r['capacity_utilization_pct']} for r in solver['vehicle_routes']]
                    utilization=alt.Chart(pd.DataFrame(capacity_rows)).mark_bar(cornerRadiusEnd=5).encode(x=alt.X('Utilization (%):Q',scale=alt.Scale(domain=[0,100])),y='Vehicle:N',color=alt.Color('Vehicle:N',scale=alt.Scale(range=PALETTE),legend=None),tooltip=['Vehicle:N','Utilization (%):Q'])
                    st.altair_chart(utilization.properties(height=max(100,min(300,len(capacity_rows)*36))),width='stretch')
                    selected=st.selectbox('Inspect vehicle schedule',[r['vehicle_id'] for r in solver['vehicle_routes']]); selected_route=next(r for r in solver['vehicle_routes'] if r['vehicle_id']==selected)
                    if selected_route['schedule']: schedule_table(selected_route['schedule'])
                else: st.warning(solver['reason'])
                st.subheader('Matched baseline comparison')
                st.dataframe(pd.DataFrame([{'Method':k,'Status':v['status'],'Drive seconds':v.get('total_drive_seconds'),'Runtime (s)':v['elapsed_seconds']} for k,v in res.items()]),hide_index=True,width='stretch')
                st.metric('Drive-time difference vs greedy','Not comparable' if fr['drive_saving_vs_greedy_pct'] is None else f'{fr["drive_saving_vs_greedy_pct"]:.2f}%')
                json_download('Download fleet report',fr,'fleet.json','fleet_json')
    with quality:
        st.subheader('Input readiness')
        audit=audit_manifests([manifest]);cov=audit['coverage_pct']
        st.dataframe(pd.DataFrame([{'Field':k.replace('_',' '),'Coverage (%)':v} for k,v in cov.items()]),hide_index=True,width='stretch')
        st.subheader('Travel-time matrix')
        st.caption(matrix.source_name+' | '+matrix.source_kind+' | seconds')
        st.dataframe(pd.DataFrame(matrix.values,index=matrix.node_ids,columns=matrix.node_ids),height=310,width='stretch')
        st.caption('Complete matrix is structurally ready for classical routing, but provenance and model applicability require independent validation.')
        json_download('Download normalized manifest',manifest.to_dict(),'manifest.json','manifest_out')
        json_download('Download travel matrix',matrix.to_dict(),'matrix.json','matrix_out')
    with impact:
        st.subheader('Business impact scenario')
        st.caption('Scenario only. Supply an avoidable operating cost per drive hour; not fuel, profit or observed savings.')
        report=st.session_state.get('single')
        if not report or len(report['results'])<2: st.info('Run a single-route benchmark with at least two methods first.')
        else:
            choices=[r['method'] for r in report['results']]; a=st.selectbox('Baseline method',choices); b=st.selectbox('Candidate method',[x for x in choices if x!=a]);rate=st.number_input('Avoidable cost per driving hour (EGP)',min_value=0.0,value=0.0,step=10.0)
            scenario=estimate_impact([report],baseline_method=a,candidate_method=b,currency='EGP',avoidable_cost_per_drive_hour=rate)['cohorts'][0]
            c=st.columns(3);c[0].metric('Drive time saved',f'{scenario["drive_seconds_saved"]:.1f} s');c[1].metric('Difference (%)','—' if scenario['drive_time_saving_pct'] is None else f'{scenario["drive_time_saving_pct"]:.2f}%');c[2].metric('Scenario value',f'{scenario["sample_scenario_value"]:.2f} EGP')
            st.caption('Uses matched matrix-based costs; negative results are additional modeled cost. Enter a real justified rate for any future pilot.')


if __name__=='__main__':
    main()
