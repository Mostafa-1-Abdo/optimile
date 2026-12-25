"""End-user entry point tests; no model files or external network calls."""
import importlib.util
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
HAS_UI=all(importlib.util.find_spec(m) is not None for m in ('streamlit','altair','ortools','pandas'))

@unittest.skipUnless(HAS_UI,'V2 UI tests require requirements-v2-ui.txt.')
class ResearchDashboardTests(unittest.TestCase):
    def setUp(self):
        from streamlit.testing.v1 import AppTest
        self.app=AppTest.from_file(str(ROOT/'src/serving/research_dashboard.py'),default_timeout=40).run()
        self.assertFalse(self.app.exception)

    def metrics(self):
        return {item.label:item.value for item in self.app.metric}

    def test_fleet_default_demo_and_hard_window_click(self):
        self.assertEqual(self.metrics()['Vehicles used'],'2')
        self.assertEqual(self.metrics()['Assigned stops'],'3')
        self.app.button(key='window_run').click().run()
        self.assertFalse(self.app.exception)
        self.assertEqual(self.app.session_state['window_result']['status'],'no_solution_found')

    def test_single_reference_demo_and_impact(self):
        self.app.radio[0].set_value('Single route demo').run()
        self.assertFalse(self.app.exception)
        self.app.button(key='single_run').click().run()
        self.assertFalse(self.app.exception)
        self.assertIn('Matrix MAE (s)',self.metrics())
        self.assertEqual(self.app.session_state['single']['reference_matrix']['source_kind'],'fixture')
        self.app.number_input[0].set_value(125.0).run()
        self.assertFalse(self.app.exception)
        self.assertIn('Scenario value',self.metrics())

    def test_playground_capacity_change_detects_unassignable_wave(self):
        self.app.radio[0].set_value('Fleet playground demo').run()
        self.assertFalse(self.app.exception)
        self.assertEqual(self.metrics()['Assigned stops'],'9')
        self.assertEqual(self.metrics()['Vehicles used'],'3')
        self.app.number_input[0].set_value(1.0).run()
        self.assertFalse(self.app.exception)
        self.assertEqual(self.app.session_state['fleet_result']['results']['ortools']['status'],'no_solution_found')

    def test_invalid_vehicle_data_rejected(self):
        from src.serving.research_dashboard import validate_vehicles
        for data in ([],{'vehicle_id':'v','capacity_cm3':5},[{'vehicle_id':'v','capacity_cm3':0}],
                     [{'vehicle_id':'v','capacity_cm3':5},{'vehicle_id':'v','capacity_cm3':6}]):
            with self.subTest(data=data),self.assertRaises(ValueError): validate_vehicles(data)
