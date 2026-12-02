import { getWeeklyPlan } from '@/services/crm';
import { history, useLocation, useParams } from '@umijs/max';
import { Spin } from 'antd';
import { useEffect } from 'react';
import { plansPath } from '../CrmPlans/planItems';

export default function LegacyWeeklyPlanRedirect() {
  const { id } = useParams<{ id: string }>();
  const { search } = useLocation();

  useEffect(() => {
    const list = plansPath('weekly');
    const query = new URLSearchParams(search);
    if (query.has('year') && query.has('month')) {
      history.replace(list + search);
      return;
    }

    let active = true;
    void getWeeklyPlan(Number(id))
      .then(({ data }) => {
        if (data?.weekStart) {
          const [year, month] = data.weekStart.split('-');
          query.set('year', year);
          query.set('month', String(Number(month)));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) history.replace(query.size ? `${list}?${query}` : list);
      });
    return () => {
      active = false;
    };
  }, [id, search]);

  return <Spin fullscreen />;
}
