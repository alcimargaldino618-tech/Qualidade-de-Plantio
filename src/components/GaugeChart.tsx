import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Text } from 'recharts';

interface GaugeChartProps {
  value: number; 
  displayValue?: number;
  needleColor?: string;
  variant?: 'percentage' | 'depth' | 'absolute' | 'spacing' | 'gemas';
}

export const GaugeChart: React.FC<GaugeChartProps> = ({ value, displayValue, needleColor, variant = 'percentage' }) => {
  const normalizedValue = React.useMemo(() => {
    if (variant === 'spacing') {
      // Specific thresholds for Spacing:
      // Green: vsMeta >= -3.33% (current <= 0.31) -> Maps to 66.66 to 100
      // Yellow: -10% <= vsMeta < -3.33% (0.31 < current <= 0.33) -> Maps to 33.33 to 66.66
      // Red: vsMeta < -10% (current > 0.33) -> Maps to 0 to 33.33
      
      if (value > -3.33) {
        // Map -3.33% to 66.66 and 10% (or more) to 100
        const capped = Math.min(10, value);
        return 66.66 + ((capped + 3.33) / (10 + 3.33)) * 33.34;
      } else if (value >= -10) {
        // Map -10% to 33.33 and -3.33% to 66.66
        return 33.33 + ((value + 10) / (10 - 3.33)) * 33.33;
      } else {
        // Map -20% (or worse) to 0 and -10% to 33.33
        const capped = Math.max(-20, value);
        return 0 + ((capped + 20) / (20 - 10)) * 33.33;
      }
    }

    if (['depth', 'absolute', 'gemas'].includes(variant)) {
      // value is (adherence - 100)
      // 0 or positive -> Green (66.66 to 100)
      // negative -> Yellow/Red (0 to 66.66)
      if (value >= 0) {
        // Map 0 to 10% (or more) to 66.66 to 100
        const capped = Math.min(10, value);
        return 66.66 + (capped / 10) * 33.34;
      } else {
        // Map -20% (or worse) to 0, 0% to 66.66
        const capped = Math.max(-20, value);
        // If capped is -20, return 0. If capped is 0, return 66.66.
        return 66.66 + (capped / 20) * 66.66;
      }
    }

    const absDev = Math.abs(value);
    
    // Proportional mapping based on thresholds:
    // Green (Bom): 0% to 0.7% deviation -> Maps to 100 to 66.6 on gauge
    // Yellow (Regular): 0.7% to 3.3% deviation -> Maps to 66.6 to 33.3 on gauge
    // Red (Ruim): 3.3% to 10% (or more) deviation -> Maps to 33.3 to 0 on gauge
    
    let val: number;
    if (absDev <= 0.7) {
      // Linear interpolation between 100 (at 0%) and 66.6 (at 0.7%)
      val = 100 - (absDev / 0.7) * 33.33;
    } else if (absDev <= 3.3) {
      // Linear interpolation between 66.6 (at 0.7%) and 33.3 (at 3.3%)
      val = 66.66 - ((absDev - 0.7) / (3.3 - 0.7)) * 33.33;
    } else {
      // Linear interpolation between 33.3 (at 3.3%) and 0 (at 10% or more)
      const cappedDev = Math.min(10, absDev);
      val = 33.33 - ((cappedDev - 3.3) / (10 - 3.3)) * 33.33;
    }
    
    return Math.min(100, Math.max(0, val));
  }, [value]);
  
  const data = [
    { name: 'Ruim', value: 33.33, color: '#ef4444' },
    { name: 'Regular', value: 33.33, color: '#facc15' },
    { name: 'Bom', value: 33.34, color: '#22c55e' },
  ];

  return (
    <div className="w-full h-full relative flex flex-col items-center justify-center overflow-visible">
      <div className="w-full h-full relative flex items-center justify-center">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
            <Pie
              data={data}
              cx="50%"
              cy="85%"
              startAngle={180}
              endAngle={0}
              innerRadius="60%"
              outerRadius="100%"
              dataKey="value"
              stroke="#fff"
              strokeWidth={1}
              isAnimationActive={false}
              paddingAngle={2}
              labelLine={false}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        
        {/* Needle */}
        <div 
          className="absolute bottom-[15%] left-1/2 w-[3px] h-[55%] origin-bottom transition-transform duration-700 ease-out"
          style={{ 
            transform: `translateX(-50%) rotate(${(normalizedValue / 100) * 180 - 90}deg)`,
            zIndex: 10,
          }}
        >
          {/* Visible part of the needle with a gap from the center */}
          <div 
            className="w-full h-[70%] absolute top-0"
            style={{ 
              background: needleColor || '#1e3a8a',
              borderRadius: '2px 2px 0 0'
            }}
          />
        </div>
        
        {/* Percentage Value (Centered at Pivot) */}
        <div className="absolute bottom-[15%] left-1/2 -translate-x-1/2 translate-y-1/2 z-20 flex items-center justify-center pointer-events-none">
          <span className="text-[12px] font-black text-[#1e3a8a] leading-none">
            {`${displayValue !== undefined && displayValue > 0 && ['gemas', 'depth', 'absolute', 'spacing'].includes(variant) ? '+' : ''}${Math.round(displayValue !== undefined ? displayValue : value)}%`}
          </span>
        </div>
      </div>
    </div>
  );
};
