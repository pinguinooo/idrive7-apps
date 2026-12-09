"""fit_to_unit (kit/tools/build.py) on Engine Vitals' app.json against made-up unit catalogs.
Run by fit_to_unit.test.js as: python3 -I fit_to_unit_driver.py <scratch dir>. Prints "ok <case>" per case; exits 1 on
the first failure."""
import copy, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'kit', 'tools'))
import build  # noqa: E402

TMP = sys.argv[1]
VC = 'de.bmw.infrastructure.VehicleCondition'
CDS = 'de.bmw.infotainment.vehicle.CDS'
CDS2 = 'de.bmw.infotainment.vehicle.CDS2'
MULTI = 'test.Multi'

spec = json.load(open(os.path.join(ROOT, 'apps', 'adam_vitals', 'app.json'), encoding='utf-8'))
# the sleep guard's entry (whether or not app.json has it yet) and one interface with two instances
spec['signals'].setdefault(VC, {'_optional': 'the car locked and left', 'VehicleCondition': 's', 'vehicleConditionNoCrc': 's'})
spec['signals'][MULTI] = {'_instances': ['1', '2'], 'value': 'rs'}


def manifest():
    return build.manifest_for(json.loads(json.dumps(spec)))


def full_catalog(m):
    """a catalog with everything the manifest asks for"""
    ifaces, inst = {}, {}
    for name, e in m['proxies'].items():
        if not isinstance(e, dict):
            continue
        ifaces[name] = {
            'fields': {f: {'getter': 1, 'notifier': 1, 'setter': 1} for f in e.get('attributes', {})},
            'methods': [{'name': x} for x in e.get('methods', [])],
            'events': [{'name': x} for x in e.get('broadcasts', [])],
        }
        i = e.get('instances')
        inst[name] = {str(n): 1 for n in (i if isinstance(i, list) else [i])}
    return {'interfaces': ifaces, 'instanceIDs': inst}


def run(cat):
    m = manifest()
    path = os.path.join(TMP, 'catalog.json')
    if cat is None:
        path = os.path.join(TMP, 'none.json')
    elif isinstance(cat, str):
        open(path, 'w').write(cat)
    else:
        json.dump(cat, open(path, 'w'))
    return m, build.fit_to_unit(m, spec, path)


def check(name, ok, detail=''):
    if not ok:
        print('FAIL %s %s' % (name, detail))
        sys.exit(1)
    print('ok ' + name)


base = manifest()
assert VC in base['proxies'] and MULTI in base['proxies']

m, miss = run(None)
check('1 no catalog: unchanged', m == base and miss == {}, miss)
m, miss = run('{not json')
check('1b unreadable catalog: unchanged', m == base and miss == {}, miss)

m, miss = run(full_catalog(base))
check('2 a catalog with everything: unchanged', m == base and miss == {}, miss)

c = full_catalog(base)
del c['interfaces'][VC]['fields']['vehicleConditionNoCrc']
m, miss = run(c)
check('3 no vehicleConditionNoCrc: only that field drops, named',
      m['proxies'][VC]['attributes'] == {'VehicleCondition': 's'} and list(miss) == [VC + ': vehicleConditionNoCrc']
      and miss[VC + ': vehicleConditionNoCrc'] == spec['signals'][VC]['_optional']
      and {k: v for k, v in m['proxies'].items() if k != VC} == {k: v for k, v in base['proxies'].items() if k != VC}, miss)

c = full_catalog(base)
del c['interfaces'][VC]
m, miss = run(c)
check('4 no VehicleCondition at all: dropped (it is _optional)',
      VC not in m['proxies'] and miss == {VC: spec['signals'][VC]['_optional']}, miss)

c = full_catalog(base)
del c['interfaces'][CDS]['fields']['statusEngineSpeed2']['notifier']
del c['interfaces'][VC]['fields']['VehicleCondition']['notifier']
m, miss = run(c)
check('5 no notifier: the s drops, the field with nothing left drops',
      m['proxies'][CDS]['attributes']['statusEngineSpeed2'] == 'r'
      and m['proxies'][VC]['attributes'] == {'vehicleConditionNoCrc': 's'}
      and miss.get(CDS + ': statusEngineSpeed2 (s)') == 'these signals'
      and VC + ': VehicleCondition (s)' in miss, miss)

c = full_catalog(base)
del c['instanceIDs'][MULTI]['2']
c['instanceIDs'][CDS] = {}
m, miss = run(c)
check('6 a missing instance drops; with none left the interface drops',
      m['proxies'][MULTI]['instances'] == ['1'] and MULTI + ': instance 2' in miss
      and CDS not in m['proxies'] and CDS + ': instance 1' in miss, miss)

c = full_catalog(base)
del c['interfaces'][CDS2]
m, miss = run(c)
check('7 a non-optional interface the unit lacks is left alone', m == base and miss == {}, miss)

V2 = 'de.bmw.infotainment.vehicle.Vehicle2'
c = full_catalog(base)
c['interfaces'][V2]['fields'] = {}
m, miss = run(c)
check('8 an interface left with nothing to use goes', V2 not in m['proxies']
      and miss.get(V2 + ': ' + ', '.join(base['proxies'][V2]['attributes'])) == 'these signals', miss)
