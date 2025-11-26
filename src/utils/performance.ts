export class PerformanceMonitor {
  private static timers: Map<string, number> = new Map();

  static startTimer(label: string): void {
    this.timers.set(label, Date.now());
  }

  static endTimer(label: string): number {
    const startTime = this.timers.get(label);
    if (!startTime) {
      throw new Error(`Timer '${label}' not found`);
    }
    
    const duration = Date.now() - startTime;
    this.timers.delete(label);
    
    return duration;
  }

  static async measureAsync<T>(
    label: string,
    fn: () => Promise<T>
  ): Promise<{ result: T; duration: number }> {
    this.startTimer(label);
    const result = await fn();
    const duration = this.endTimer(label);
    
    return { result, duration };
  }

  static measure<T>(
    label: string,
    fn: () => T
  ): { result: T; duration: number } {
    this.startTimer(label);
    const result = fn();
    const duration = this.endTimer(label);
    
    return { result, duration };
  }

  static checkPerformanceThreshold(
    duration: number,
    threshold: number,
    operation: string
  ): void {
    if (duration > threshold) {
      console.warn(`Performance Warning: ${operation} took ${duration}ms (threshold: ${threshold}ms)`);
    }
  }
}

// Performance targets from requirements
export const PERFORMANCE_TARGETS = {
  ROUTING_DECISION_MAX_TIME: 200, // ms
  TRANSFER_BRIEFING_MAX_TIME: 5000, // ms
  DATABASE_QUERY_MAX_TIME: 100, // ms
  CACHE_LOOKUP_MAX_TIME: 10, // ms
  AI_SUMMARY_MAX_TIME: 3000, // ms
} as const;

export class RoutingPerformanceTracker {
  private static metrics = {
    totalRoutingRequests: 0,
    totalRoutingTime: 0,
    averageRoutingTime: 0,
    requestsOverThreshold: 0,
    successRate: 0,
    totalRequests: 0,
    successfulRequests: 0
  };

  static trackRoutingRequest(duration: number, success: boolean): void {
    this.metrics.totalRoutingRequests++;
    this.metrics.totalRoutingTime += duration;
    this.metrics.averageRoutingTime = this.metrics.totalRoutingTime / this.metrics.totalRoutingRequests;
    
    this.metrics.totalRequests++;
    if (success) {
      this.metrics.successfulRequests++;
    }
    this.metrics.successRate = this.metrics.successfulRequests / this.metrics.totalRequests;

    if (duration > PERFORMANCE_TARGETS.ROUTING_DECISION_MAX_TIME) {
      this.metrics.requestsOverThreshold++;
    }
  }

  static getMetrics() {
    return { ...this.metrics };
  }

  static reset(): void {
    this.metrics = {
      totalRoutingRequests: 0,
      totalRoutingTime: 0,
      averageRoutingTime: 0,
      requestsOverThreshold: 0,
      successRate: 0,
      totalRequests: 0,
      successfulRequests: 0
    };
  }
}